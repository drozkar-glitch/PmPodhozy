// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	const MAX_GUILD_CHAT_MESSAGES = 120;
	const MAX_RECENT_GUILD_CONVS = 8;
	const GUILD_THREAD_RATE_FALLBACK_MS = 25000;
	const GUILD_THREAD_MATCH_MAX_AGE_MS = 10 * 60 * 1000;

	const guildConvMetaById = new Map();
	const recentGuildConvsById = new Map();
	let activeGuildConv = null;
	let lastOpenedConvIsGuild = false;
	let guildChatMsgSeq = 0;

	function normChatMatchText(str) {
		return String(str || '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/\s+/g, ' ')
			.trim();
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
				const catType = String(item.type || '').trim().toLowerCase();
				const title = String(item.title || '').trim();
				const prev = guildConvMetaById.get(cid);
				guildConvMetaById.set(cid, {
					type: catType || prev?.type || '',
					title: title || prev?.title || ''
				});
			}
		}
	}

	function recordConvCategoryPayload(catObj) {
		if (!catObj || typeof catObj !== 'object') return;
		const catType = String(catObj.type || '').trim().toLowerCase();
		if (!catType || !Array.isArray(catObj.teasers)) return;
		for (const t of catObj.teasers) {
			const cid = parseInt(t?.id, 10);
			if (!cid || Number.isNaN(cid)) continue;
			const title = String(t?.title || '').trim();
			guildConvMetaById.set(cid, { type: catType, title });
			if (catType !== 'guild') {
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

	function isConfirmedGuildConversation(conv) {
		if (!conv || typeof conv !== 'object') return false;
		const cid = parseInt(conv.id, 10);
		if (!cid || Number.isNaN(cid)) return false;
		if (Array.isArray(conv.adminIds) && conv.adminIds.length === 0) return false;
		if (conv.isDirect === true || conv.isPrivate === true) return false;

		seedGuildConvHeadersFromFH();
		const meta = guildConvMetaById.get(cid);
		if (meta?.type === 'social' || meta?.type === 'official' || meta?.type === 'private') return false;
		if (meta?.type === 'guild') return true;

		const rawType = conv.type ?? conv.category;
		if (typeof rawType === 'string') {
			const low = rawType.trim().toLowerCase();
			if (low === 'guild' || low === 'clan') return true;
			if (low === 'social' || low === 'official' || low === 'private' || low === 'direct') return false;
		} else if (typeof rawType === 'number') {
			if (rawType === 3 || rawType === 7) return true;
			if (rawType === 1 || rawType === 2) return false;
		}
		return false;
	}

	function normalizeConvMessage(m) {
		if (!m || typeof m !== 'object') return null;
		const msgId = parseInt(m.id ?? m.messageId, 10);
		const senderObj = (m.sender && typeof m.sender === 'object') ? m.sender : ((m.player && typeof m.player === 'object') ? m.player : null);
		const senderId = parseInt(senderObj?.player_id ?? senderObj?.id, 10) || 0;
		const senderName = String(senderObj?.name || '').trim();
		if (senderId > 0 && senderName && !playerMeta.has(senderId)) {
			playerMeta.set(senderId, { name: senderName, isSelf: senderId === parseInt(FH.Player?.ID, 10), isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' });
		}
		const text = String(m.text ?? '').trim();
		const attachment = (m.attachment && typeof m.attachment === 'object') ? m.attachment : null;
		if (!text && !attachment) return null;
		return {
			id: (!Number.isNaN(msgId) && msgId > 0) ? msgId : 0,
			seq: ++guildChatMsgSeq,
			senderId,
			senderName: senderName || (senderId > 0 ? (playerMeta.get(senderId)?.name || FH.Players?.Dict?.[senderId]?.PlayerName || `Hr\u00e1\u010d #${senderId}`) : ''),
			text,
			attachment
		};
	}

	function mergeMessagesIntoGuildConv(rec, rawMsgs, reverseUntaggedBatch) {
		if (!rec || !Array.isArray(rawMsgs) || rawMsgs.length === 0) return false;
		const list = reverseUntaggedBatch ? rawMsgs.slice().reverse() : rawMsgs;
		let changed = false;

		for (const raw of list) {
			const norm = normalizeConvMessage(raw);
			if (!norm) continue;
			const key = norm.id > 0 ? `id_${norm.id}` : `seq_${norm.seq}`;
			const existing = rec.msgMap.get(key);
			if (existing) {
				if (existing.text !== norm.text || Boolean(existing.attachment) !== Boolean(norm.attachment)) {
					existing.text = norm.text;
					existing.attachment = norm.attachment || existing.attachment;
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
			const newestFirst = conv.messages.length > 1 && (firstId > lastId || (firstId === 0 && lastId === 0));
			mergeMessagesIntoGuildConv(rec, conv.messages, newestFirst);
		}

		activeGuildConv = rec;
		lastOpenedConvIsGuild = true;
		return true;
	}

	function detectGuildThreadRate(rawTitle, isGold) {
		const title = String(rawTitle || '').trim();
		if (!title) return null;
		let copperMult = null;
		let goldMult = null;

		const multRe = /(?:^|[^\d.,])([12][.,]\d{1,2})(?![.,]\d)\s*(?:x|\u00d7)?/gi;
		let m;
		while ((m = multRe.exec(title)) !== null) {
			const val = parseFloat(m[1].replace(',', '.'));
			if (Number.isNaN(val)) continue;
			if (val >= 1.78 && val <= 2.05) copperMult = val;
			else if (val >= 1.08 && val <= 1.75) goldMult = val;
		}
		if (copperMult === null && /(?:^|[^\d.,])2\s*(?:x|\u00d7)(?![\d])/i.test(title)) {
			copperMult = 2.0;
		}
		const pctRe = /(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{1,2})?)\s*%/g;
		while ((m = pctRe.exec(title)) !== null) {
			const pct = parseFloat(m[1].replace(',', '.'));
			if (Number.isNaN(pct)) continue;
			if (pct >= 78 && pct <= 105 && copperMult === null) copperMult = Math.round((1 + (pct / 100)) * 10000) / 10000;
			else if (pct >= 8 && pct <= 75 && goldMult === null) goldMult = Math.round((1 + (pct / 100)) * 10000) / 10000;
		}

		const chosen = isGold ? goldMult : copperMult;
		if (chosen === null) return null;
		return { mult: chosen, pct: Math.round((chosen - 1) * 10000) / 100 };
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

		FH.proxy.addHandler('ConversationService', 'getOverviewForCategory', (data) => {
			recordConvCategoryPayload(data?.responseData?.category);
		});

		FH.proxy.addHandler('ConversationService', 'getCategory', (data) => {
			recordConvCategoryPayload(data?.responseData);
		});

		FH.proxy.addHandler('ConversationService', 'getConversation', (data) => {
			ingestConversationOpen(data?.responseData);
			if ($('#OwnPartBoxBody').length > 0) scheduleActiveBoxRefresh(25);
		});

		FH.proxy.addHandler('ConversationService', 'getMessages', (data, postData) => {
			const msgs = Array.isArray(data?.responseData) ? data.responseData : data?.responseData?.messages;
			if (!Array.isArray(msgs) || msgs.length === 0) return;
			const reqArgs = extractMatchingRequestData(postData, 'getMessages');
			const cid = parseInt(reqArgs?.[0] ?? msgs[0]?.conversationId, 10) || activeGuildConv?.id || 0;
			const rec = cid ? recentGuildConvsById.get(cid) : null;
			if (!rec) return;
			const firstId = parseInt(msgs[0]?.id, 10) || 0;
			const lastId = parseInt(msgs[msgs.length - 1]?.id, 10) || 0;
			const newestFirst = msgs.length > 1 && (firstId > lastId || (firstId === 0 && lastId === 0));
			if (mergeMessagesIntoGuildConv(rec, msgs, newestFirst) && $('#OwnPartBoxBody').length > 0) {
				scheduleActiveBoxRefresh(25);
			}
		});

		FH.proxy.addHandler('ConversationService', 'sendMessage', (data, postData) => {
			const msg = data?.responseData;
			if (!msg || typeof msg !== 'object') return;
			const reqArgs = extractMatchingRequestData(postData, 'sendMessage');
			const cid = parseInt(msg.conversationId ?? reqArgs?.[0], 10) || (lastOpenedConvIsGuild ? activeGuildConv?.id : 0) || 0;
			const rec = cid ? recentGuildConvsById.get(cid) : null;
			if (!rec) return;
			if (mergeMessagesIntoGuildConv(rec, [msg], false) && $('#OwnPartBoxBody').length > 0) {
				scheduleActiveBoxRefresh(20);
			}
		});

		FH.proxy.addHandler('ConversationService', 'markMessageRead', () => {
			if (activeGuildConv && activeGuildConv.closedAt === 0) {
				activeGuildConv.closedAt = Date.now();
			}
		});

		if (typeof FH.proxy.addWsHandler === 'function') {
			FH.proxy.addWsHandler('ConversationService', 'getNewMessage', (data) => {
				const msg = data?.responseData || data;
				if (!msg || typeof msg !== 'object') return;
				const cid = parseInt(msg.conversationId, 10) || 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				if (mergeMessagesIntoGuildConv(rec, [msg], false) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(20);
				}
			});
		}
	}
