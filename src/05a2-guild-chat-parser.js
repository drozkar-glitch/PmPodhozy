// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function parseGuildChatPositions(rawText, slotsCount, mode, contextHints) {
		const raw = String(rawText || '').trim();
		if (!raw) return { places: [], sequencePlaces: [], repeatCount: 1, appliesToAllBatch: false, isAll: false, isCancel: false };

		const normRaw = normChatMatchText(raw);
		const isCancel = /\b(zpet|rusim|storno|sry|sorry|omyl|nic|neberu)\b/.test(normRaw);
		const appliesToAllBatch = /\b(vsude|oboje|obe|vsechny|vsech|komplet)\b/.test(normRaw);

		let textWithoutRates = normRaw
			.replace(/\(\s*[\d\s.,]+\s*\)/g, ' ')
			.replace(/\[\s*[\d\s.,]+\s*\]/g, ' ')
			.replace(/\b[12][.,](?:0\d*|8\d*|9\d*)\s*(?:x|\u00d7)?\b/g, ' ')
			.replace(/\b[12][.,]\d+\s*(?:x|\u00d7)\b/g, ' ')
			.replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ');

		let repeatCount = 1;
		textWithoutRates = textWithoutRates.replace(/(?:^|[^\d.,])(\d{1,2})\s*(?:x|\u00d7|\*)(?![.,])/gi, (full, numStr) => {
			const lead = (full[0] && !/\d/.test(full[0])) ? full[0] : '';
			const n = parseInt(numStr, 10);
			if (n >= 2 && n <= 15) repeatCount = Math.max(repeatCount, n);
			return lead + ' ';
		});

		if (mode === 'offer' && /\b(vse(?:chno|chny)?|all|full|volne)\b/.test(textWithoutRates)) {
			const all = [];
			for (let p = 1; p <= slotsCount; p++) all.push(p);
			return { places: all, sequencePlaces: [], repeatCount, appliesToAllBatch: true, isAll: true, isCancel: false };
		}

		const hasExplicitP = /\bp\s*[1-7]\b/i.test(raw);
		const mentionsTarget = Boolean(
			contextHints?.directClause ||
			(contextHints?.ownerNorm && contextHints.ownerNorm.length >= 3 && normRaw.includes(contextHints.ownerNorm)) ||
			(contextHints?.gbWord && contextHints.gbWord.length >= 4 && normRaw.includes(contextHints.gbWord))
		);

		if (mode === 'claim' && !hasExplicitP && !mentionsTarget && !isCancel && repeatCount === 1 && !appliesToAllBatch && raw.length > 28) {
			return { places: [], sequencePlaces: [], repeatCount: 1, appliesToAllBatch: false, isAll: false, isCancel: false };
		}

		let cleaned = textWithoutRates
			.replace(/\b(?:lvl?|uroven|za|cca|od|do)\s*\d+\b/g, ' ')
			.replace(/\b\d+\s*(?:min|hod|h|s|sec|bv|fp|ks|sekt\w*)\b/g, ' ')
			.replace(/\b\d{2,}\b/g, ' ');

		const hasRangeSyntax = /(?:p\s*)?[1-7]\s*(?:[-\u2013\u2014~]|az|\.\.+)\s*(?:p\s*)?[1-7]\b/.test(cleaned);
		const sequencePlaces = [];
		if (!hasRangeSyntax) {
			const seqRe = /(?:^|[^\w\d]|p\s*)([1-7])(?=$|[^\w\d])/g;
			let qm;
			while ((qm = seqRe.exec(cleaned)) !== null) {
				const qv = parseInt(qm[1], 10);
				if (qv >= 1 && qv <= slotsCount) sequencePlaces.push(qv);
			}
		}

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

		return { places: found, sequencePlaces, repeatCount, appliesToAllBatch, isAll: false, isCancel };
	}

	function analyzeGuildConvForGb(convRec, ownerId, ownerName, entity, curLevel, slotsCount, liveState) {
		if (!convRec || !Array.isArray(convRec.messages) || convRec.messages.length === 0) return null;
		const msgs = convRec.messages;
		const entityIdNum = parseInt(entity?.id, 10) || 0;
		const cityEntityIdStr = String(entity?.cityentity_id || '');
		const gbFullName = resolveBuildingName(cityEntityIdStr, '');
		const ownerNorm = normChatMatchText(ownerName);
		const gbNorm = normChatMatchText(gbFullName);
		const gbWord = gbNorm.split(' ').find(w => w.length >= 4) || gbNorm;
		const baseHints = { ownerNorm, gbNorm, gbWord, directClause: false };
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
			const batch = findOwnerAttachmentBatch(msgs, anchorIdx, ownerId);
			const batchSize = Math.max(1, batch.items.length);
			const targetPos = batch.targetBatchPos;
			const targetItem = batch.items[targetPos] || null;
			const isMultiBatch = batchSize > 1;

			const offeredSet = new Set();
			let hasExplicitOffer = false;
			let afterBatchOtherGb = false;
			const directByBatchPos = Array.from({ length: batchSize }, () => new Map());
			const poolTokensByPlace = new Map();

			const applyOwnerOfferMsg = (txt, isDirect) => {
				const parsed = parseGuildChatPositions(txt, slotsCount, 'offer', { ...baseHints, directClause: isDirect });
				if (parsed.places.length > 0) {
					hasExplicitOffer = true;
					for (const p of parsed.places) offeredSet.add(p);
					return true;
				}
				return false;
			};

			const removeSenderFromPools = (senderId) => {
				for (const arr of poolTokensByPlace.values()) {
					for (let k = arr.length - 1; k >= 0; k--) {
						if (arr[k].playerId === senderId) arr.splice(k, 1);
					}
				}
			};

			const setDirectClaim = (k, senderId, senderName, place) => {
				if (k < 0 || k >= batchSize || !(place >= 1 && place <= slotsCount)) return;
				directByBatchPos[k].set(`${senderId}_${place}`, {
					playerId: senderId,
					playerName: senderName,
					isSelf: senderId === myId,
					place
				});
			};
			const clearDirectClaimsForSender = (k, senderId) => {
				if (k < 0 || k >= batchSize) return;
				for (const key of Array.from(directByBatchPos[k].keys())) {
					if (key.startsWith(`${senderId}_`)) directByBatchPos[k].delete(key);
				}
			};
			const remainingTrackerByPos = Array.from({ length: batchSize }, () => null);
			const chainActiveByPos = Array.from({ length: batchSize }, () => false);
			const addPoolClaim = (senderId, senderName, place, copies) => {
				if (!(place >= 1 && place <= slotsCount)) return;
				if (!poolTokensByPlace.has(place)) poolTokensByPlace.set(place, []);
				const list = poolTokensByPlace.get(place);
				for (let c = 0; c < copies; c++) {
					list.push({ playerId: senderId, playerName: senderName, isSelf: senderId === myId, place });
				}
			};
			const tryConsumeChainSubtraction = (k, parsedPlaces) => {
				const minLen = chainActiveByPos[k] ? 1 : 2;
				if (parsedPlaces.length < minLen) return null;
				const baseSet = remainingTrackerByPos[k] || (offeredSet.size > 0 ? new Set(offeredSet) : null);
				if (baseSet && parsedPlaces.every(x => baseSet.has(x)) && (baseSet.size - parsedPlaces.length) === 1) {
					const newSet = new Set(parsedPlaces);
					let removedPlace = null;
					for (const bp of baseSet) { if (!newSet.has(bp)) removedPlace = bp; }
					if (removedPlace !== null) {
						remainingTrackerByPos[k] = newSet;
						chainActiveByPos[k] = true;
						return removedPlace;
					}
				}
				return null;
			};

			for (let i = batch.startMsgIdx; i < msgs.length; i++) {
				const m = msgs[i];
				const attInfo = extractGbAttachmentInfo(m);
				if (attInfo) {
					if (i > batch.endMsgIdx && !isMatchingGbAttachment(m, ownerId, entityIdNum, cityEntityIdStr, curLevel, true)) {
						afterBatchOtherGb = true;
					}
					if (!m.text || m.senderId !== ownerId || afterBatchOtherGb) continue;
				}
				if (!m.text || m.senderId <= 0) continue;

				const clauseRes = (isMultiBatch && targetItem)
					? extractClauseForTargetGb(m.text, targetItem, batch.items)
					: { scope: 'batch', text: m.text };

				if (afterBatchOtherGb && clauseRes.scope !== 'direct') {
					const nm = normChatMatchText(m.text);
					const mentionsOwner = ownerNorm.length >= 3 && nm.includes(ownerNorm);
					const mentionsGb = gbWord.length >= 4 && nm.includes(gbWord);
					if (!mentionsOwner && !mentionsGb) continue;
				}

				if (m.senderId === ownerId) {
					if (clauseRes.scope !== 'other') {
						if (applyOwnerOfferMsg(clauseRes.text ?? m.text, clauseRes.scope === 'direct')) {
							for (let k = 0; k < batchSize; k++) {
								remainingTrackerByPos[k] = new Set(offeredSet);
								chainActiveByPos[k] = false;
							}
						}
					}
					continue;
				}

				if (isMultiBatch) {
					let matchedAnySpecificGb = false;
					for (let k = 0; k < batchSize; k++) {
						const ck = extractClauseForTargetGb(m.text, batch.items[k], batch.items);
						if (ck.scope !== 'direct') continue;
						matchedAnySpecificGb = true;
						const pk = parseGuildChatPositions(ck.text ?? '', slotsCount, 'claim', { ...baseHints, directClause: true });
						if (pk.isCancel && pk.places.length === 0) {
							clearDirectClaimsForSender(k, m.senderId);
						} else if (pk.places.length === 1) {
							const removed1 = tryConsumeChainSubtraction(k, pk.places);
							const p = removed1 !== null ? removed1 : pk.places[0];
							setDirectClaim(k, m.senderId, m.senderName, p);
							if (removed1 === null && remainingTrackerByPos[k]) remainingTrackerByPos[k].delete(p);
						} else if (pk.places.length >= 2) {
							const removed = tryConsumeChainSubtraction(k, pk.places);
							if (removed !== null) {
								setDirectClaim(k, m.senderId, m.senderName, removed);
							} else if (pk.places.length <= 3) {
								for (const p of pk.places) {
									setDirectClaim(k, m.senderId, m.senderName, p);
									if (remainingTrackerByPos[k]) remainingTrackerByPos[k].delete(p);
								}
							}
						}
					}
					if (matchedAnySpecificGb) continue;
				}

				const evalText = clauseRes.text ?? m.text;
				const parsed = parseGuildChatPositions(evalText, slotsCount, 'claim', { ...baseHints, directClause: false });
				if (parsed.isCancel && parsed.places.length === 0) {
					for (let k = 0; k < batchSize; k++) clearDirectClaimsForSender(k, m.senderId);
					removeSenderFromPools(m.senderId);
					continue;
				}

				if (!isMultiBatch) {
					if (parsed.places.length === 1) {
						const removed1 = tryConsumeChainSubtraction(0, parsed.places);
						const p = removed1 !== null ? removed1 : parsed.places[0];
						setDirectClaim(0, m.senderId, m.senderName, p);
						if (removed1 === null && remainingTrackerByPos[0]) remainingTrackerByPos[0].delete(p);
					} else if (parsed.places.length >= 2) {
						const removedPlace = tryConsumeChainSubtraction(0, parsed.places);
						if (removedPlace !== null) {
							setDirectClaim(0, m.senderId, m.senderName, removedPlace);
						} else if (parsed.places.length <= 2) {
							for (const p of parsed.places) {
								setDirectClaim(0, m.senderId, m.senderName, p);
								if (remainingTrackerByPos[0]) remainingTrackerByPos[0].delete(p);
							}
						}
					}
					continue;
				}

				if (parsed.appliesToAllBatch || parsed.repeatCount >= batchSize) {
					for (const p of parsed.places) {
						for (let k = 0; k < batchSize; k++) {
							setDirectClaim(k, m.senderId, m.senderName, p);
							if (remainingTrackerByPos[k]) remainingTrackerByPos[k].delete(p);
						}
					}
					continue;
				}

				if (parsed.sequencePlaces.length === batchSize && parsed.repeatCount === 1) {
					const removed0 = parsed.places.length >= 2 ? tryConsumeChainSubtraction(targetPos, parsed.places) : null;
					if (removed0 !== null) {
						addPoolClaim(m.senderId, m.senderName, removed0, 1);
					} else {
						for (let k = 0; k < batchSize; k++) {
							const seqPlace = parsed.sequencePlaces[k];
							if (seqPlace >= 1 && seqPlace <= slotsCount) {
								setDirectClaim(k, m.senderId, m.senderName, seqPlace);
							}
						}
					}
					continue;
				}

				if (parsed.places.length >= 1) {
					const removedChain = tryConsumeChainSubtraction(targetPos, parsed.places);
					const claimPlaces = removedChain !== null ? [removedChain] : (parsed.places.length <= 2 ? parsed.places : []);
					const copies = Math.min(batchSize, Math.max(1, parsed.repeatCount));
					for (const p of claimPlaces) {
						addPoolClaim(m.senderId, m.senderName, p, copies);
					}
				}
			}

			if (!hasExplicitOffer && batch.startMsgIdx > 0) {
				const prevMsg = msgs[batch.startMsgIdx - 1];
				if (prevMsg.senderId === ownerId && !prevMsg.attachment && prevMsg.text && prevMsg.text.length <= 80) {
					const preClause = (isMultiBatch && targetItem)
						? extractClauseForTargetGb(prevMsg.text, targetItem, batch.items)
						: { scope: 'batch', text: prevMsg.text };
					if (preClause.scope !== 'other') {
						applyOwnerOfferMsg(preClause.text ?? prevMsg.text, preClause.scope === 'direct');
					}
				}
			}

			const claimsList = isMultiBatch
				? resolvePoolClaimsForTargetBatchGb(batch, slotsCount, directByBatchPos, poolTokensByPlace, liveState, myId)
				: Array.from(directByBatchPos[0].values());
			const claimsBySender = new Map();
			for (const cl of claimsList) {
				const prev = claimsBySender.get(cl.playerId);
				if (!prev || cl.place < prev.place) claimsBySender.set(cl.playerId, cl);
			}

			return {
				matchedGb: true,
				matchType: 'attachment',
				batchSize,
				batchPos: targetPos + 1,
				hasExplicitOffer,
				offeredSet,
				claimsList,
				claimsBySender
			};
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
					const parsed = parseGuildChatPositions(tail, slotsCount, 'offer', baseHints);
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
		return { matchedGb: true, matchType: 'chain', batchSize: 1, batchPos: 1, hasExplicitOffer: true, offeredSet, claimsList: Array.from(claimsBySender.values()), claimsBySender };
	}
