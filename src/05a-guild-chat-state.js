// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	const MAX_GUILD_CHAT_MESSAGES = 120;
	const MAX_RECENT_GUILD_CONVS = 8;
	const GUILD_THREAD_RATE_FALLBACK_MS = 25000;
	const GUILD_THREAD_MATCH_MAX_AGE_MS = 45 * 60 * 1000;

	const guildConvMetaById = new Map();
	const recentGuildConvsById = new Map();
	const guildChatParticipantIds = new Set();
	let activeGuildConv = null;
	let lastOpenedConvIsGuild = false;
	let lastBrowsedCategory = '';
	let guildChatMsgSeq = 0;

	function normChatMatchText(str) {
		return String(str || '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/\s+/g, ' ')
			.trim();
	}

	function extractCategoryKind(rawVal) {
		const rawStr = (rawVal && typeof rawVal === 'object')
			? String(rawVal.value ?? rawVal.type ?? rawVal.name ?? rawVal.id ?? '')
			: String(rawVal ?? '');
		const low = rawStr.trim().toLowerCase();
		if (low === 'guild' || low === 'clan') return 'guild';
		if (low === 'social') return 'social';
		if (low === 'official' || low === 'system' || low === 'announcements') return 'official';
		if (low === 'private' || low === 'direct') return 'private';
		return '';
	}

	function cleanGuildThreadTitle(rawTitle) {
		const cleaned = String(rawTitle || '').replace(/\s+/g, ' ').trim();
		if (!cleaned) return 'Cechovn\u00ed vl\u00e1kno';
		const chars = Array.from(cleaned);
		return chars.length > 30 ? (chars.slice(0, 29).join('').trim() + '\u2026') : cleaned;
	}

	function formatPlacesCompact(placesInput) {
		const arr = Array.from(new Set(Array.from(placesInput || []).map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= 9))).sort((a, b) => a - b);
		if (arr.length === 0) return '';
		if (arr.length === 1) return `P${arr[0]}`;
		const parts = [];
		let start = arr[0];
		let prev = arr[0];
		for (let i = 1; i <= arr.length; i++) {
			const cur = arr[i];
			if (cur === prev + 1) {
				prev = cur;
				continue;
			}
			parts.push(start === prev ? `${start}` : (prev === start + 1 ? `${start}, ${prev}` : `${start}\u2013${prev}`));
			start = cur;
			prev = cur;
		}
		return parts.join(', ');
	}

	function seedGuildConvHeadersFromFH() {
		const sources = [];
		if (Array.isArray(FH.Main?.Conversations) && FH.Main.Conversations.length > 0) {
			sources.push(FH.Main.Conversations);
		}
		try {
			const raw = FH.Storage.getItem('ConversationsHeaders');
			if (raw) {
				const parsed = JSON.parse(raw);
				if (Array.isArray(parsed)) sources.push(parsed);
			}
		} catch (_) {}

		for (const list of sources) {
			for (const item of list) {
				if (!item || typeof item !== 'object' || item.id === '__lastCleanup') continue;
				const cid = parseInt(item.id, 10);
				if (!cid || Number.isNaN(cid)) continue;
				const catKind = extractCategoryKind(item.type ?? item.category);
				const title = String(item.title || '').trim();
				const prev = guildConvMetaById.get(cid);
				guildConvMetaById.set(cid, {
					type: catKind || prev?.type || '',
					title: title || prev?.title || ''
				});
			}
		}
	}

	function recordTeasersWithKind(teasersArr, catKind) {
		if (!catKind || !Array.isArray(teasersArr)) return;
		for (const t of teasersArr) {
			const cid = parseInt(t?.id ?? t?.conversationId, 10);
			if (!cid || Number.isNaN(cid)) continue;
			const itemKind = extractCategoryKind(t?.type ?? t?.category) || catKind;
			const title = String(t?.title || '').trim();
			const prevTitle = guildConvMetaById.get(cid)?.title || '';
			guildConvMetaById.set(cid, { type: itemKind, title: title || prevTitle });
			if (itemKind !== 'guild') {
				recentGuildConvsById.delete(cid);
				if (activeGuildConv && activeGuildConv.id === cid) {
					activeGuildConv = null;
					lastOpenedConvIsGuild = false;
				}
			} else if (recentGuildConvsById.has(cid) && title) {
				recentGuildConvsById.get(cid).title = title;
			}
		}
	}

	function ingestOverviewOrCategoryResponse(method, resp, reqArgs) {
		if (!resp || typeof resp !== 'object') return;
		const reqKind = extractCategoryKind(reqArgs?.[0]);
		if (reqKind) lastBrowsedCategory = reqKind;

		if (resp.category && typeof resp.category === 'object') {
			const ck = extractCategoryKind(resp.category.type ?? resp.category.category) || reqKind;
			if (ck) {
				lastBrowsedCategory = ck;
				recordTeasersWithKind(resp.category.teasers, ck);
			}
		}
		if (Array.isArray(resp.categories)) {
			for (const cObj of resp.categories) {
				const ck = extractCategoryKind(cObj?.type ?? cObj?.category ?? cObj?.id);
				if (ck && Array.isArray(cObj?.teasers)) recordTeasersWithKind(cObj.teasers, ck);
			}
		} else if (resp.categories && typeof resp.categories === 'object') {
			for (const [k, cObj] of Object.entries(resp.categories)) {
				const ck = extractCategoryKind(cObj?.type ?? k);
				const arr = Array.isArray(cObj) ? cObj : cObj?.teasers;
				if (ck && Array.isArray(arr)) recordTeasersWithKind(arr, ck);
			}
		}
		for (const [fieldKey, mappedKind] of [
			['clanTeasers', 'guild'], ['guildTeasers', 'guild'], ['clan', 'guild'], ['guild', 'guild'],
			['socialTeasers', 'social'], ['social', 'social'],
			['systemTeasers', 'official'], ['officialTeasers', 'official'], ['official', 'official'], ['system', 'official']
		]) {
			const sub = resp[fieldKey];
			if (Array.isArray(sub)) recordTeasersWithKind(sub, mappedKind);
			else if (sub && typeof sub === 'object' && Array.isArray(sub.teasers)) recordTeasersWithKind(sub.teasers, mappedKind);
		}
		if (Array.isArray(resp.teasers)) {
			const topKind = extractCategoryKind(resp.type ?? resp.category ?? resp.activeCategory)
				|| reqKind
				|| (method === 'getOverview' && (parseInt(FH.Guild?.ID, 10) > 0 || myClanId > 0) ? 'guild' : '');
			if (topKind) {
				lastBrowsedCategory = topKind;
				recordTeasersWithKind(resp.teasers, topKind);
			}
		}
	}

	function checkConvParticipantsGuildStatus(conv) {
		const pids = new Set();
		const myId = parseInt(FH.Player?.ID, 10) || 0;
		if (Array.isArray(conv?.messages)) {
			for (const m of conv.messages) {
				const pid = parseInt(m?.sender?.player_id ?? m?.player?.player_id, 10);
				if (pid > 0 && pid !== myId) pids.add(pid);
			}
		}
		if (Array.isArray(conv?.participants)) {
			for (const p of conv.participants) {
				const pid = parseInt(p?.player_id ?? p?.player?.player_id ?? p?.id ?? p, 10);
				if (pid > 0 && pid !== myId) pids.add(pid);
			}
		}
		let confirmedGuildCount = 0;
		for (const pid of pids) {
			const rel = evaluateOwnerRelation(pid);
			if (rel.reason === 'guild' || rel.reason === 'guild_cached') {
				confirmedGuildCount++;
				continue;
			}
			const d = FH.Players?.Dict?.[pid];
			const meta = playerMeta.get(pid);
			const explicitNonGuild = (d?.IsGuildMember === false) || (meta?.isGuildMember === false) || rel.allowed === true;
			if (explicitNonGuild) return { hasNonGuild: true, confirmedGuildCount };
		}
		return { hasNonGuild: false, confirmedGuildCount };
	}

	function isConfirmedGuildConversation(conv) {
		if (!conv || typeof conv !== 'object') return false;
		const cid = parseInt(conv.id, 10);
		if (!cid || Number.isNaN(cid)) return false;
		if (Array.isArray(conv.adminIds) && conv.adminIds.length === 0) return false;
		if (conv.isDirect === true || conv.isPrivate === true || conv.type === 1) return false;

		seedGuildConvHeadersFromFH();
		const meta = guildConvMetaById.get(cid);
		if (meta?.type === 'social' || meta?.type === 'official' || meta?.type === 'private') return false;
		if (meta?.type === 'guild') return true;

		if (conv.type === 3 || conv.type === 7) return true;
		if (conv.isClanConversation === true || conv.isGuildConversation === true || conv.clanOnly === true) return true;
		if (conv.clanId !== undefined && conv.clanId !== null && parseInt(conv.clanId, 10) > 0) return true;

		const directKind = extractCategoryKind(conv.category ?? conv.categoryType ?? conv.type);
		if (directKind === 'guild') return true;
		if (directKind === 'social' || directKind === 'official' || directKind === 'private') return false;

		const pStatus = checkConvParticipantsGuildStatus(conv);
		if (pStatus.hasNonGuild) {
			guildConvMetaById.set(cid, { type: 'social', title: String(conv.title || '').trim() });
			return false;
		}
		if (lastBrowsedCategory === 'social' || lastBrowsedCategory === 'official') return false;
		if (lastBrowsedCategory === 'guild') return true;
		if (Array.isArray(conv.adminIds) && conv.adminIds.length > 0 && pStatus.confirmedGuildCount >= 1 && (parseInt(FH.Guild?.ID, 10) > 0 || myClanId > 0)) {
			return true;
		}
		return false;
	}

	function normalizeConvMessage(m, assumeSelf) {
		if (!m || typeof m !== 'object') return null;
		const msgId = parseInt(m.id ?? m.messageId, 10);
		const myId = parseInt(FH.Player?.ID, 10) || 0;
		const senderObj = (m.sender && typeof m.sender === 'object') ? m.sender : ((m.player && typeof m.player === 'object') ? m.player : null);
		let senderId = parseInt(senderObj?.player_id ?? senderObj?.id ?? m.senderId ?? m.player_id, 10) || 0;
		if (senderId <= 0 && (assumeSelf || senderObj?.is_self === true || m.is_self === true || m.isSelf === true)) {
			senderId = myId;
		}
		const senderName = String(senderObj?.name || (senderId === myId ? (FH.Player?.Name || '') : '') || '').trim();
		if (senderId > 0 && senderName && !playerMeta.has(senderId)) {
			playerMeta.set(senderId, { name: senderName, isSelf: senderId === myId, isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' });
		}
		const text = String(m.text ?? '').trim();
		const attachment = (m.attachment && typeof m.attachment === 'object') ? m.attachment : null;
		if (!text && !attachment) return null;
		const attSig = attachment
			? `${attachment.type?.value ?? attachment.type ?? ''}:${attachment.cityEntityId ?? attachment.city_entity_id ?? ''}:${attachment.level ?? ''}:${attachment.cityMapEntityId ?? attachment.entityId ?? ''}`
			: '';
		return {
			id: (!Number.isNaN(msgId) && msgId > 0) ? msgId : 0,
			seq: ++guildChatMsgSeq,
			senderId,
			senderName: senderName || (senderId > 0 ? (playerMeta.get(senderId)?.name || FH.Players?.Dict?.[senderId]?.PlayerName || `Hr\u00e1\u010d #${senderId}`) : ''),
			text,
			attachment,
			attSig,
			ingestedAt: Date.now()
		};
	}

	function mergeMessagesIntoGuildConv(rec, rawMsgs, reverseUntaggedBatch, assumeSelf) {
		if (!rec || !Array.isArray(rawMsgs) || rawMsgs.length === 0) return false;
		const list = reverseUntaggedBatch ? rawMsgs.slice().reverse() : rawMsgs;
		const isSingleIncremental = list.length === 1;
		let changed = false;

		for (const raw of list) {
			const norm = normalizeConvMessage(raw, assumeSelf);
			if (!norm) continue;
			if (isSingleIncremental && rec.messages.length > 0) {
				const tailStart = Math.max(0, rec.messages.length - 4);
				let dupEntry = null;
				for (let t = rec.messages.length - 1; t >= tailStart; t--) {
					const prev = rec.messages[t];
					if (
						prev.senderId === norm.senderId &&
						prev.text === norm.text &&
						prev.attSig === norm.attSig &&
						(norm.id === 0 || prev.id === 0 || prev.id === norm.id) &&
						Math.abs(norm.ingestedAt - (prev.ingestedAt || 0)) < 4500
					) {
						dupEntry = prev;
						break;
					}
				}
				if (dupEntry) {
					if (dupEntry.id === 0 && norm.id > 0) {
						rec.msgMap.delete(`seq_${dupEntry.seq}`);
						dupEntry.id = norm.id;
						rec.msgMap.set(`id_${dupEntry.id}`, dupEntry);
						changed = true;
					}
					continue;
				}
			}
			const key = norm.id > 0 ? `id_${norm.id}` : `seq_${norm.seq}`;
			const existing = rec.msgMap.get(key);
			if (existing) {
				if (existing.text !== norm.text || Boolean(existing.attachment) !== Boolean(norm.attachment)) {
					existing.text = norm.text;
					existing.attachment = norm.attachment || existing.attachment;
					existing.attSig = norm.attSig || existing.attSig;
					changed = true;
				}
			} else {
				rec.msgMap.set(key, norm);
				changed = true;
			}
		}

		if (!changed) return false;
		const all = Array.from(rec.msgMap.values());
		all.sort((a, b) => (a.id > 0 && b.id > 0 && a.id !== b.id) ? (a.id - b.id) : (a.seq - b.seq));
		if (all.length > MAX_GUILD_CHAT_MESSAGES) {
			const trimmed = all.slice(all.length - MAX_GUILD_CHAT_MESSAGES);
			rec.msgMap.clear();
			for (const item of trimmed) {
				rec.msgMap.set(item.id > 0 ? `id_${item.id}` : `seq_${item.seq}`, item);
			}
			rec.messages = trimmed;
		} else {
			rec.messages = all;
		}
		rec.updatedAt = Date.now();
		return true;
	}

	function ingestConversationOpen(conv) {
		if (!isConfirmedGuildConversation(conv)) {
			lastOpenedConvIsGuild = false;
			activeGuildConv = null;
			return false;
		}
		const cid = parseInt(conv.id, 10);
		const metaTitle = guildConvMetaById.get(cid)?.title || '';
		const title = String(conv.title || metaTitle || '').trim();
		guildConvMetaById.set(cid, { type: 'guild', title });

		let rec = recentGuildConvsById.get(cid);
		if (!rec) {
			rec = { id: cid, isGuild: true, title, msgMap: new Map(), messages: [], openedAt: Date.now(), closedAt: 0, updatedAt: Date.now() };
		} else {
			if (title) rec.title = title;
			rec.openedAt = Date.now();
			rec.closedAt = 0;
			rec.updatedAt = Date.now();
			recentGuildConvsById.delete(cid);
		}
		recentGuildConvsById.set(cid, rec);
		while (recentGuildConvsById.size > MAX_RECENT_GUILD_CONVS) {
			const oldestKey = recentGuildConvsById.keys().next().value;
			recentGuildConvsById.delete(oldestKey);
		}

		if (Array.isArray(conv.messages) && conv.messages.length > 0) {
			const firstId = parseInt(conv.messages[0]?.id, 10) || 0;
			const lastId = parseInt(conv.messages[conv.messages.length - 1]?.id, 10) || 0;
			if (firstId === 0 && lastId === 0 && rec.msgMap.size > 0) {
				rec.msgMap.clear();
				rec.messages = [];
			}
			const newestFirst = conv.messages.length > 1 && (firstId > lastId || (firstId === 0 && lastId === 0));
			mergeMessagesIntoGuildConv(rec, conv.messages, newestFirst, false);
		}

		activeGuildConv = rec;
		lastOpenedConvIsGuild = true;
		if (Array.isArray(conv.participants)) {
			for (const p of conv.participants) { const pid = parseInt(p?.player_id ?? p?.player?.player_id ?? p?.id ?? p, 10); if (pid > 0) guildChatParticipantIds.add(pid); }
		}
		for (const m of rec.messages.slice(-20)) { if (m.senderId > 0 && FH.Players?.Dict?.[m.senderId]?.IsGuildMember !== false) guildChatParticipantIds.add(m.senderId); }
		return true;
	}

	function setupGuildChatTrackers() {
		seedGuildConvHeadersFromFH();
		if (FH.Main?.OpenConversation) {
			ingestConversationOpen(FH.Main.OpenConversation);
		}
		window.addEventListener('forgehammer#StartUpDone', () => {
			seedGuildConvHeadersFromFH();
			if (FH.Main?.OpenConversation) ingestConversationOpen(FH.Main.OpenConversation);
		}, { once: true, passive: true });

		FH.proxy.addHandler('ConversationService', 'all', (data, postData) => {
			const m = data?.requestMethod;
			const resp = data?.responseData;
			if (!m) return;
			const reqArgs = extractMatchingRequestData(postData, m);

			if (m === 'getOverview' || m === 'getOverviewForCategory' || m === 'getCategory' || m === 'getTeasers') {
				ingestOverviewOrCategoryResponse(m, resp, reqArgs);
				return;
			}
			if (m === 'getConversation') {
				ingestConversationOpen(resp);
				if ($('#OwnPartBoxBody').length > 0) scheduleActiveBoxRefresh(25);
				return;
			}
			if (m === 'getMessages') {
				const msgs = Array.isArray(resp) ? resp : resp?.messages;
				if (!Array.isArray(msgs) || msgs.length === 0) return;
				const cid = parseInt(reqArgs?.[0]?.conversationId ?? reqArgs?.[0] ?? msgs[0]?.conversationId, 10) || activeGuildConv?.id || 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				const firstId = parseInt(msgs[0]?.id, 10) || 0;
				const lastId = parseInt(msgs[msgs.length - 1]?.id, 10) || 0;
				const newestFirst = msgs.length > 1 && (firstId > lastId || (firstId === 0 && lastId === 0));
				if (mergeMessagesIntoGuildConv(rec, msgs, newestFirst, false) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(25);
				}
				return;
			}
			if (m === 'sendMessage') {
				const reqCid = parseInt(reqArgs?.[0]?.conversationId ?? reqArgs?.[0], 10) || 0;
				const cid = parseInt(resp?.conversationId ?? resp?.conversation_id, 10) || reqCid || (lastOpenedConvIsGuild ? activeGuildConv?.id : 0) || 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				const reqText = typeof reqArgs?.[1] === 'string'
					? reqArgs[1]
					: (typeof reqArgs?.[0]?.text === 'string' ? reqArgs[0].text : (typeof reqArgs?.[0] === 'string' ? reqArgs[0] : ''));
				const msgObj = (resp && typeof resp === 'object' && !Array.isArray(resp) && (resp.text !== undefined || resp.attachment))
					? resp
					: (reqText ? { text: reqText } : null);
				if (msgObj && mergeMessagesIntoGuildConv(rec, [msgObj], false, true) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(20);
				}
				return;
			}
			if (m === 'markMessageRead') {
				if (activeGuildConv && activeGuildConv.closedAt === 0) {
					activeGuildConv.closedAt = Date.now();
				}
			}
		});

		if (typeof FH.proxy.addWsHandler === 'function') {
			FH.proxy.addWsHandler('ConversationService', 'getNewMessage', (data) => {
				const raw = data?.responseData ?? data;
				if (!raw || typeof raw !== 'object') return;
				const msg = Array.isArray(raw)
					? (typeof raw[1] === 'object' ? raw[1] : raw[0])
					: (raw.message && typeof raw.message === 'object' ? raw.message : raw);
				if (!msg || typeof msg !== 'object') return;
				const arrCid = Array.isArray(raw) && typeof raw[0] === 'number' ? raw[0] : 0;
				const cid = parseInt(msg.conversationId ?? msg.conversation_id ?? raw.conversationId ?? raw.conversation_id ?? arrCid, 10)
					|| (lastOpenedConvIsGuild && activeGuildConv && activeGuildConv.closedAt === 0 ? activeGuildConv.id : 0)
					|| 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				if (mergeMessagesIntoGuildConv(rec, [msg], false, false) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(20);
				}
			});
		}
	}
