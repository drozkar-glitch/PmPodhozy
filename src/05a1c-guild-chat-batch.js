// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function findOwnerAttachmentBatch(msgs, anchorIdx, ownerId) {
		const makeItem = (idx) => {
			const info = extractGbAttachmentInfo(msgs[idx]);
			if (!info || info.ownerId !== ownerId) return null;
			return {
				msgIdx: idx,
				ownerId: info.ownerId,
				entityId: info.entityId,
				cityEntityId: info.cityEntityId,
				level: info.level,
				profile: buildGbAliasProfile(info.cityEntityId, info.rawName)
			};
		};

		const centerItem = makeItem(anchorIdx);
		if (!centerItem) return { items: [], targetBatchPos: 0, startMsgIdx: anchorIdx, endMsgIdx: anchorIdx };

		const canBridgeOwnerNote = (noteMsg, adjProfileA, adjProfileB) => {
			if (!noteMsg || noteMsg.senderId !== ownerId) return false;
			const nt = normChatMatchText(noteMsg.text || '');
			if (!nt) return false;
			if (/\b(vsude|oboje|obe|vsechny|vsech|komplet|\d+\s*x)\b/.test(nt)) return true;
			if (adjProfileA && findProfileSpansInText(nt, adjProfileA).length > 0) return true;
			if (adjProfileB && findProfileSpansInText(nt, adjProfileB).length > 0) return true;
			return false;
		};

		const before = [];
		let pendingNote = null;
		let prevProfile = centerItem.profile;
		for (let i = anchorIdx - 1; i >= 0 && before.length < 11; i--) {
			const info = extractGbAttachmentInfo(msgs[i]);
			if (info) {
				if (info.ownerId !== ownerId) break;
				const cand = makeItem(i);
				if (pendingNote && !canBridgeOwnerNote(pendingNote, cand.profile, prevProfile)) break;
				before.push(cand);
				prevProfile = cand.profile;
				pendingNote = null;
				continue;
			}
			if (msgs[i]?.senderId !== ownerId || pendingNote !== null) break;
			pendingNote = msgs[i];
		}
		before.reverse();

		const after = [];
		pendingNote = null;
		prevProfile = centerItem.profile;
		for (let i = anchorIdx + 1; i < msgs.length && (before.length + 1 + after.length) < 12; i++) {
			const info = extractGbAttachmentInfo(msgs[i]);
			if (info) {
				if (info.ownerId !== ownerId) break;
				const cand = makeItem(i);
				if (pendingNote && !canBridgeOwnerNote(pendingNote, prevProfile, cand.profile)) break;
				after.push(cand);
				prevProfile = cand.profile;
				pendingNote = null;
				continue;
			}
			if (msgs[i]?.senderId !== ownerId || pendingNote !== null) break;
			pendingNote = msgs[i];
		}

		const items = [...before, centerItem, ...after];
		const targetBatchPos = before.length;
		return {
			items,
			targetBatchPos,
			startMsgIdx: items[0].msgIdx,
			endMsgIdx: items[items.length - 1].msgIdx
		};
	}

	function didSelfAlreadyHoldInOtherBatchGb(ownerId, batchItem, place) {
		try {
			ensureInspectedLoaded();
			for (const rec of Object.values(knownSelfContribs || {})) {
				if (!rec || parseInt(rec.ownerId, 10) !== ownerId) continue;
				if (parseInt(rec.selfPlace, 10) !== place) continue;
				const recLv = parseInt(rec.level, 10) || 0;
				const levelOk = (batchItem.level === null || !(batchItem.level > 0) || (recLv > 0 && recLv === batchItem.level));
				if (!levelOk) continue;
				const sameEntity = batchItem.entityId > 0 && parseInt(rec.entityId, 10) === batchItem.entityId;
				const sameCityType = Boolean(batchItem.cityEntityId && rec.cityEntityId === batchItem.cityEntityId);
				if (sameEntity || sameCityType) return true;
			}
			for (const [k, snap] of Object.entries(inspectedGbs || {})) {
				if (!snap || !k.startsWith(`${ownerId}_`)) continue;
				if (parseInt(snap.selfPlace, 10) !== place || !(snap.selfFp > 0)) continue;
				const snapLv = parseInt(snap.level, 10) || 0;
				const levelOk = (batchItem.level === null || !(batchItem.level > 0) || (snapLv > 0 && snapLv === batchItem.level));
				if (!levelOk) continue;
				const snapEntId = parseInt(k.split('_')[1], 10) || 0;
				const sameEntity = batchItem.entityId > 0 && snapEntId === batchItem.entityId;
				const sameCityType = Boolean(batchItem.cityEntityId && snap.cityEntityId === batchItem.cityEntityId);
				if (sameEntity || sameCityType) return true;
			}
		} catch (_) {}
		return false;
	}

	function resolvePoolClaimsForTargetBatchGb(batch, slotsCount, directByBatchPos, poolTokensByPlace, liveState, myId) {
		const batchSize = batch.items.length;
		const targetPos = batch.targetBatchPos;
		const ownerId = batch.items[targetPos]?.ownerId || 0;
		const targetDirectMap = directByBatchPos[targetPos] || new Map();
		const outMap = new Map();
		for (const dc of targetDirectMap.values()) {
			outMap.set(`${dc.playerId}_${dc.place}`, dc);
		}
		let myLiveHeldOnTarget = 0;
		if (myId > 0 && liveState?.holderByPlace) {
			for (const [pl, pid] of liveState.holderByPlace.entries()) {
				if (pid === myId && (myLiveHeldOnTarget === 0 || pl < myLiveHeldOnTarget)) myLiveHeldOnTarget = pl;
			}
		}

		for (let p = 1; p <= slotsCount; p++) {
			const tokens = (poolTokensByPlace.get(p) || []).slice();
			if (tokens.length === 0) continue;

			const gbAssigned = new Array(batchSize).fill(null);
			for (let k = 0; k < batchSize; k++) {
				for (const dc of (directByBatchPos[k] || new Map()).values()) {
					if (dc.place === p) {
						gbAssigned[k] = { playerId: dc.playerId, direct: true };
						break;
					}
				}
			}
			if (gbAssigned[targetPos]) continue;

			const usedTokenIdx = new Set();

			const liveHolderPid = liveState?.holderByPlace?.get(p) || 0;
			if (liveHolderPid > 0) {
				const tIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && t.playerId === liveHolderPid);
				if (tIdx >= 0) usedTokenIdx.add(tIdx);
				gbAssigned[targetPos] = {
					playerId: liveHolderPid,
					playerName: tIdx >= 0 ? tokens[tIdx].playerName : '',
					hasChatToken: tIdx >= 0,
					fulfilledLive: true
				};
			}

			let selfUsedInOtherBatchGb = false;
			for (let k = 0; k < batchSize; k++) {
				if (k === targetPos || gbAssigned[k]) continue;
				if (didSelfAlreadyHoldInOtherBatchGb(ownerId, batch.items[k], p)) {
					const selfIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && t.isSelf);
					if (selfIdx >= 0) {
						usedTokenIdx.add(selfIdx);
						gbAssigned[k] = tokens[selfIdx];
						selfUsedInOtherBatchGb = true;
					}
				}
			}

			if (!gbAssigned[targetPos] && liveState?.partialByPid && liveState.partialByPid.size > 0) {
				const partIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && !t.isSelf && (liveState.partialByPid.get(t.playerId) || 0) > 0);
				if (partIdx >= 0) {
					usedTokenIdx.add(partIdx);
					gbAssigned[targetPos] = tokens[partIdx];
				}
			}

			let freeBatchSlots = 0;
			for (let k = 0; k < batchSize; k++) {
				if (!gbAssigned[k]?.direct) freeBatchSlots++;
			}
			const withinBatchCapacity = tokens.length <= freeBatchSlots;

			const assignOrder = [];
			if (myLiveHeldOnTarget > 0 && myLiveHeldOnTarget !== p) {
				for (let k = 0; k < batchSize; k++) if (k !== targetPos) assignOrder.push(k);
				assignOrder.push(targetPos);
			} else {
				for (let k = 0; k < batchSize; k++) assignOrder.push(k);
			}

			for (const k of assignOrder) {
				if (gbAssigned[k]) continue;
				const nextIdx = tokens.findIndex((_, idx) => !usedTokenIdx.has(idx));
				if (nextIdx < 0) break;
				usedTokenIdx.add(nextIdx);
				gbAssigned[k] = tokens[nextIdx];
			}

			const chosen = gbAssigned[targetPos];
			if (chosen && !chosen.direct && chosen.playerId > 0) {
				if (!chosen.fulfilledLive || (chosen.playerId === myId && chosen.hasChatToken)) {
					outMap.set(`${chosen.playerId}_${p}`, {
						playerId: chosen.playerId,
						playerName: chosen.playerName,
						isSelf: chosen.playerId === myId,
						place: p,
						sharedBatchOk: withinBatchCapacity
					});
				}
			}

			const unusedSelfToken = tokens.find((t, idx) => !usedTokenIdx.has(idx) && t.isSelf);
			const anySelfToken = tokens.find(t => t.isSelf);
			const selfCanAlsoTargetHere = myLiveHeldOnTarget === 0 || myLiveHeldOnTarget === p || Boolean(unusedSelfToken);
			if (liveHolderPid === 0 && !chosen?.direct && !selfUsedInOtherBatchGb && selfCanAlsoTargetHere && anySelfToken && !outMap.has(`${myId}_${p}`)) {
				outMap.set(`${myId}_${p}`, {
					playerId: myId,
					playerName: anySelfToken.playerName,
					isSelf: true,
					place: p,
					sharedBatchOk: withinBatchCapacity
				});
			}
		}

		return Array.from(outMap.values());
	}
