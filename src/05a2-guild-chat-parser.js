// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function parseGuildChatPositions(rawText, slotsCount, mode, contextHints) {
		const raw = String(rawText || '').trim();
		if (!raw) return { places: [], isAll: false, isCancel: false };

		const normRaw = normChatMatchText(raw);
		const isCancel = /\b(zpet|rusim|storno|sry|sorry|omyl|nic|neberu)\b/.test(normRaw);
		if (mode === 'offer' && /\b(vse(?:chno|chny)?|all|full|volne)\b/.test(normRaw)) {
			const all = [];
			for (let p = 1; p <= slotsCount; p++) all.push(p);
			return { places: all, isAll: true, isCancel: false };
		}

		const hasExplicitP = /\bp\s*[1-7]\b/i.test(raw);
		const mentionsTarget = Boolean(
			(contextHints?.ownerNorm && contextHints.ownerNorm.length >= 3 && normRaw.includes(contextHints.ownerNorm)) ||
			(contextHints?.gbWord && contextHints.gbWord.length >= 4 && normRaw.includes(contextHints.gbWord))
		);

		if (mode === 'claim' && !hasExplicitP && !mentionsTarget && !isCancel && raw.length > 28) {
			return { places: [], isAll: false, isCancel: false };
		}

		let cleaned = normRaw
			.replace(/\(\s*[\d\s.,]+\s*\)/g, ' ')
			.replace(/\[\s*[\d\s.,]+\s*\]/g, ' ')
			.replace(/\b[12][.,](?:0\d*|8\d*|9\d*)\s*(?:x|\u00d7)?\b/g, ' ')
			.replace(/\b[12][.,]\d+\s*(?:x|\u00d7)\b/g, ' ')
			.replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ')
			.replace(/\b(?:lvl?|uroven|za|cca|od|do)\s*\d+\b/g, ' ')
			.replace(/\b\d+\s*(?:min|hod|h|s|sec|bv|fp|ks|sekt\w*)\b/g, ' ')
			.replace(/\b\d{2,}\b/g, ' ');

		const found = [];
		const pushPlace = (n) => {
			const v = parseInt(n, 10);
			if (v >= 1 && v <= slotsCount && !found.includes(v)) found.push(v);
		};

		cleaned = cleaned.replace(/(?:p\s*)?([1-7])\s*(?:[-\u2013\u2014~]|az|\.\.+)\s*(?:p\s*)?([1-7])\b/g, (_, a, b) => {
			const s = Math.min(parseInt(a, 10), parseInt(b, 10));
			const e = Math.max(parseInt(a, 10), parseInt(b, 10));
			for (let k = s; k <= e; k++) pushPlace(k);
			return ' ';
		});

		const singleRe = /(?:^|[^\w\d]|p\s*)([1-7])(?=$|[^\w\d])/g;
		let sm;
		while ((sm = singleRe.exec(cleaned)) !== null) {
			pushPlace(sm[1]);
		}

		return { places: found, isAll: false, isCancel };
	}

	function isMatchingGbAttachment(msg, ownerId, entityIdNum, cityEntityIdStr, curLevel, allowNextLevel) {
		const att = msg?.attachment;
		if (!att || typeof att !== 'object') return false;
		const attType = String(att.type?.value ?? att.type ?? '').trim().toLowerCase();
		const attCityId = String(att.cityEntityId || att.city_entity_id || '');
		if (attType !== 'great_building' && !(attCityId && attType.includes('building'))) return false;

		const attOwnerId = parseInt(att.player?.player_id ?? att.player_id ?? att.playerId ?? att.ownerId, 10) || msg.senderId;
		if (attOwnerId !== ownerId) return false;

		const attEntityId = parseInt(att.cityMapEntityId ?? att.entityId ?? att.entity_id, 10) || 0;
		const sameBuilding = (attCityId && cityEntityIdStr)
			? (attCityId === cityEntityIdStr)
			: Boolean(attEntityId > 0 && entityIdNum > 0 && attEntityId === entityIdNum);
		if (!sameBuilding) return false;

		const attLv = (att.level !== undefined && att.level !== null && att.level !== '') ? parseInt(att.level, 10) : null;
		if (attLv !== null && !Number.isNaN(attLv) && curLevel > 0) {
			if (attLv === curLevel) return true;
			if (allowNextLevel && attLv === curLevel + 1) return true;
			return false;
		}
		return true;
	}

	function analyzeGuildConvForGb(convRec, ownerId, ownerName, entity, curLevel, slotsCount) {
		if (!convRec || !Array.isArray(convRec.messages) || convRec.messages.length === 0) return null;
		const msgs = convRec.messages;
		const entityIdNum = parseInt(entity?.id, 10) || 0;
		const cityEntityIdStr = String(entity?.cityentity_id || '');
		const gbFullName = resolveBuildingName(cityEntityIdStr, '');
		const ownerNorm = normChatMatchText(ownerName);
		const gbNorm = normChatMatchText(gbFullName);
		const gbWord = gbNorm.split(' ').find(w => w.length >= 4) || gbNorm;
		const hints = { ownerNorm, gbNorm, gbWord };
		const myId = parseInt(FH.Player?.ID, 10) || 0;

		let anchorIdx = -1;
		for (let i = msgs.length - 1; i >= 0; i--) {
			if (isMatchingGbAttachment(msgs[i], ownerId, entityIdNum, cityEntityIdStr, curLevel, false)) {
				anchorIdx = i;
				break;
			}
		}
		if (anchorIdx < 0) {
			for (let i = msgs.length - 1; i >= 0; i--) {
				if (isMatchingGbAttachment(msgs[i], ownerId, entityIdNum, cityEntityIdStr, curLevel, true)) {
					anchorIdx = i;
					break;
				}
			}
		}

		if (anchorIdx >= 0) {
			const offeredSet = new Set();
			let hasExplicitOffer = false;
			let otherGbStarted = false;
			const claimsBySender = new Map();

			const applyOwnerOfferMsg = (txt) => {
				const parsed = parseGuildChatPositions(txt, slotsCount, 'offer', hints);
				if (parsed.places.length > 0) {
					hasExplicitOffer = true;
					for (const p of parsed.places) offeredSet.add(p);
					return true;
				}
				return false;
			};

			if (msgs[anchorIdx].text && msgs[anchorIdx].senderId === ownerId) {
				applyOwnerOfferMsg(msgs[anchorIdx].text);
			}

			let remainingTracker = null;
			for (let i = anchorIdx + 1; i < msgs.length; i++) {
				const m = msgs[i];
				if (m.attachment && typeof m.attachment === 'object') {
					const mAttType = String(m.attachment.type?.value ?? m.attachment.type ?? '').toLowerCase();
					if (mAttType === 'great_building' || m.attachment.cityEntityId) {
						if (!isMatchingGbAttachment(m, ownerId, entityIdNum, cityEntityIdStr, curLevel, true)) {
							otherGbStarted = true;
						}
						continue;
					}
				}
				if (!m.text || m.senderId <= 0) continue;

				if (otherGbStarted) {
					const nm = normChatMatchText(m.text);
					const mentionsThisOwner = ownerNorm.length >= 3 && nm.includes(ownerNorm);
					const mentionsThisGb = gbWord.length >= 4 && nm.includes(gbWord);
					if (!mentionsThisOwner && !mentionsThisGb) continue;
				}

				if (m.senderId === ownerId) {
					if (applyOwnerOfferMsg(m.text)) {
						remainingTracker = new Set(offeredSet);
					}
					continue;
				}

				const parsed = parseGuildChatPositions(m.text, slotsCount, 'claim', hints);
				if (parsed.isCancel && parsed.places.length === 0) {
					claimsBySender.delete(m.senderId);
					continue;
				}
				if (parsed.places.length === 1) {
					const p = parsed.places[0];
					claimsBySender.set(m.senderId, { playerId: m.senderId, playerName: m.senderName, isSelf: m.senderId === myId, place: p });
					if (remainingTracker) remainingTracker.delete(p);
				} else if (parsed.places.length >= 2) {
					const baseSet = remainingTracker || (offeredSet.size > 0 ? new Set(offeredSet) : null);
					if (baseSet && parsed.places.every(x => baseSet.has(x)) && (baseSet.size - parsed.places.length) === 1) {
						const newSet = new Set(parsed.places);
						let removedPlace = null;
						for (const bp of baseSet) { if (!newSet.has(bp)) removedPlace = bp; }
						if (removedPlace !== null) {
							claimsBySender.set(m.senderId, { playerId: m.senderId, playerName: m.senderName, isSelf: m.senderId === myId, place: removedPlace });
							remainingTracker = newSet;
						}
					}
				}
			}

			if (!hasExplicitOffer && anchorIdx > 0) {
				const prevMsg = msgs[anchorIdx - 1];
				if (prevMsg.senderId === ownerId && !prevMsg.attachment && prevMsg.text && prevMsg.text.length <= 24) {
					applyOwnerOfferMsg(prevMsg.text);
				}
			}

			return { matchedGb: true, matchType: 'attachment', hasExplicitOffer, offeredSet, claimsBySender };
		}

		if (ownerNorm.length < 3 || gbWord.length < 3) return null;
		const chainMatches = [];
		const startScan = Math.max(0, msgs.length - 25);
		for (let i = startScan; i < msgs.length; i++) {
			const m = msgs[i];
			if (!m.text) continue;
			const lines = m.text.split(/\r\n|\r|\n/);
			for (const line of lines) {
				const nl = normChatMatchText(line);
				if (nl.includes(ownerNorm) && (nl.includes(gbNorm) || nl.includes(gbWord))) {
					let tail = nl.replace(ownerNorm, ' ');
					if (gbNorm) tail = tail.replace(gbNorm, ' ');
					tail = tail.replace(gbWord, ' ');
					const parsed = parseGuildChatPositions(tail, slotsCount, 'offer', hints);
					chainMatches.push({ msg: m, places: parsed.places });
					break;
				}
			}
		}

		if (chainMatches.length === 0) return null;
		const latest = chainMatches[chainMatches.length - 1];
		const offeredSet = new Set(latest.places);
		const claimsBySender = new Map();
		for (let i = 1; i < chainMatches.length; i++) {
			const prevSet = new Set(chainMatches[i - 1].places);
			const curSet = new Set(chainMatches[i].places);
			const removed = [];
			for (const p of prevSet) { if (!curSet.has(p)) removed.push(p); }
			const sender = chainMatches[i].msg;
			if (removed.length === 1 && sender.senderId > 0 && sender.senderId !== ownerId) {
				claimsBySender.set(sender.senderId, { playerId: sender.senderId, playerName: sender.senderName, isSelf: sender.senderId === myId, place: removed[0] });
			}
		}
		return { matchedGb: true, matchType: 'chain', hasExplicitOffer: true, offeredSet, claimsBySender };
	}

	function findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount) {
		if (!lastOpenedConvIsGuild || !activeGuildConv || !activeGuildConv.isGuild) return null;
		const now = Date.now();

		const candidates = [activeGuildConv];
		for (const rec of Array.from(recentGuildConvsById.values()).reverse()) {
			if (rec && rec.isGuild && rec.id !== activeGuildConv.id) candidates.push(rec);
		}

		for (const rec of candidates) {
			if (rec.closedAt > 0 && (now - rec.closedAt) > GUILD_THREAD_MATCH_MAX_AGE_MS) continue;
			const analysis = analyzeGuildConvForGb(rec, ownerId, ownerName, entity, curLevel, slotsCount);
			if (analysis && analysis.matchedGb) {
				return { convRec: rec, analysis };
			}
		}

		const freshOpenOrJustClosed = (activeGuildConv.closedAt === 0) || ((now - activeGuildConv.closedAt) <= GUILD_THREAD_RATE_FALLBACK_MS);
		if (freshOpenOrJustClosed) {
			return { convRec: activeGuildConv, analysis: null };
		}
		return null;
	}

	function peekGuildThreadRateForGb(ownerId, ownerName, entity, curLevel, isGold, slotsCount) {
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount);
		if (!hit) return null;
		return detectGuildThreadRate(hit.convRec.title, isGold);
	}

	function peekGuildClaimedPlacesByPlayer(ownerId, ownerName, entity, curLevel, slotsCount) {
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount);
		if (!hit || !hit.analysis || !hit.analysis.matchedGb) return null;
		const out = new Map();
		for (const claim of hit.analysis.claimsBySender.values()) {
			if (!claim.isSelf && claim.playerId > 0 && claim.place >= 1) {
				out.set(claim.playerId, claim.place);
			}
		}
		return out;
	}

	function resolveGuildChatDetails(ctx, occupiedByOther) {
		const { ownerId, ownerName, entity, curLevel, isGold, slotsCount, extInvestors } = ctx;
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount);
		if (!hit) return null;

		const { convRec, analysis } = hit;
		const threadRate = detectGuildThreadRate(convRec.title, isGold);
		const threadTitle = cleanGuildThreadTitle(convRec.title);
		const threadFullTitle = String(convRec.title || threadTitle).trim();

		if (!analysis || !analysis.matchedGb) {
			if (!threadRate) return null;
			return {
				convId: convRec.id,
				threadTitle,
				threadFullTitle,
				threadRate,
				matchedGb: false,
				hasExplicitOffer: false,
				offerLabel: '',
				myClaimedPlaces: [],
				pendingOtherList: [],
				slots: {}
			};
		}

		const heldPlaceByPid = new Map();
		for (const [placeKey, occ] of Object.entries(occupiedByOther || {})) {
			const pNum = parseInt(placeKey, 10);
			if (occ && occ.playerId > 0 && pNum >= 1) {
				const prev = heldPlaceByPid.get(occ.playerId);
				if (prev === undefined || pNum < prev) heldPlaceByPid.set(occ.playerId, pNum);
			}
		}
		const partialByPid = new Map();
		if (Array.isArray(extInvestors)) {
			for (const inv of extInvestors) {
				if (inv && !inv.isSelf && inv.playerId > 0 && inv.fp > 0) partialByPid.set(inv.playerId, inv.fp);
			}
		}

		const slots = {};
		for (let p = 1; p <= slotsCount; p++) {
			const isOffered = analysis.hasExplicitOffer ? analysis.offeredSet.has(p) : true;
			slots[p] = {
				isOffered,
				isUnoffered: Boolean(analysis.hasExplicitOffer && !isOffered),
				isMine: false,
				otherClaims: []
			};
		}

		const myClaimedPlaces = [];
		const pendingOtherList = [];
		for (const claim of analysis.claimsBySender.values()) {
			const p = claim.place;
			if (!slots[p]) continue;
			if (claim.isSelf) {
				slots[p].isMine = true;
				if (!myClaimedPlaces.includes(p)) myClaimedPlaces.push(p);
			} else {
				const heldPlace = heldPlaceByPid.get(claim.playerId);
				const fulfilledClaim = (heldPlace !== undefined && heldPlace <= p);
				if (!fulfilledClaim) {
					const entry = {
						playerId: claim.playerId,
						playerName: claim.playerName || `Hr\u00e1\u010d #${claim.playerId}`,
						place: p,
						partialFp: partialByPid.get(claim.playerId) || 0
					};
					slots[p].otherClaims.push(entry);
					pendingOtherList.push(entry);
				}
			}
		}

		myClaimedPlaces.sort((a, b) => a - b);
		pendingOtherList.sort((a, b) => a.place - b.place);

		return {
			convId: convRec.id,
			threadTitle,
			threadFullTitle,
			threadRate,
			matchedGb: true,
			matchType: analysis.matchType,
			hasExplicitOffer: analysis.hasExplicitOffer,
			offerLabel: analysis.hasExplicitOffer ? formatPlacesCompact(analysis.offeredSet) : '',
			myClaimedPlaces,
			pendingOtherList,
			slots
		};
	}
