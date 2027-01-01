// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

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

	function findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, liveState) {
		if (!lastOpenedConvIsGuild || !activeGuildConv || !activeGuildConv.isGuild) return null;
		const now = Date.now();

		const candidates = [activeGuildConv];
		for (const rec of Array.from(recentGuildConvsById.values()).reverse()) {
			if (rec && rec.isGuild && rec.id !== activeGuildConv.id) candidates.push(rec);
		}

		for (const rec of candidates) {
			if (rec.closedAt > 0 && (now - rec.closedAt) > GUILD_THREAD_MATCH_MAX_AGE_MS) continue;
			const analysis = analyzeGuildConvForGb(rec, ownerId, ownerName, entity, curLevel, slotsCount, liveState);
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
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, null);
		if (!hit) return null;
		return detectGuildThreadRate(hit.convRec.title, isGold);
	}

	function peekGuildClaimedPlacesByPlayer(ownerId, ownerName, entity, curLevel, slotsCount) {
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, null);
		if (!hit || !hit.analysis || !hit.analysis.matchedGb) return null;
		const out = new Map();
		for (const claim of hit.analysis.claimsBySender.values()) {
			if (!claim.isSelf && claim.playerId > 0 && claim.place >= 1) {
				out.set(claim.playerId, claim.place);
			}
		}
		return out;
	}

	function resolveGuildChatDetails(ctx, occupiedByOther, myHeldSlot) {
		const { ownerId, ownerName, entity, curLevel, isGold, slotsCount, extInvestors } = ctx;
		const myId = parseInt(FH.Player?.ID, 10) || 0;
		const myPlayerName = String(
			FH.Player?.Name ||
			(myId > 0 ? (playerMeta.get(myId)?.name || FH.Players?.Dict?.[myId]?.PlayerName) : '') ||
			'Ty'
		).trim() || 'Ty';

		const heldPlaceByPid = new Map();
		const holderByPlace = new Map();
		if (myHeldSlot !== null && myHeldSlot !== undefined && myHeldSlot >= 1 && myId > 0) {
			holderByPlace.set(myHeldSlot, myId);
			heldPlaceByPid.set(myId, myHeldSlot);
		}
		for (const [placeKey, occ] of Object.entries(occupiedByOther || {})) {
			const pNum = parseInt(placeKey, 10);
			if (occ && occ.playerId > 0 && pNum >= 1) {
				holderByPlace.set(pNum, occ.playerId);
				const prev = heldPlaceByPid.get(occ.playerId);
				if (prev === undefined || pNum < prev) heldPlaceByPid.set(occ.playerId, pNum);
			}
		}
		const partialByPid = new Map();
		if (Array.isArray(extInvestors)) {
			for (const inv of extInvestors) {
				if (inv && !inv.isSelf && inv.playerId > 0 && inv.fp > 0 && !heldPlaceByPid.has(inv.playerId)) {
					partialByPid.set(inv.playerId, inv.fp);
				}
			}
		}

		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, { holderByPlace, partialByPid });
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
				myPlayerName,
				matchedGb: false,
				batchSize: 1,
				batchPos: 1,
				hasExplicitOffer: false,
				offerLabel: '',
				myClaimedPlaces: [],
				pendingOtherList: [],
				slots: {}
			};
		}

		const slots = {};
		for (let p = 1; p <= slotsCount; p++) {
			const isOffered = analysis.hasExplicitOffer ? analysis.offeredSet.has(p) : true;
			slots[p] = {
				isOffered,
				isUnoffered: Boolean(analysis.hasExplicitOffer && !isOffered),
				isMine: false,
				sharedBatchOk: false,
				otherClaims: []
			};
		}

		const myClaimedPlaces = [];
		const pendingOtherList = [];
		const allClaims = Array.isArray(analysis.claimsList) ? analysis.claimsList : Array.from(analysis.claimsBySender.values());
		for (const claim of allClaims) {
			const p = claim.place;
			if (!slots[p]) continue;
			if (claim.isSelf) {
				slots[p].isMine = true;
				if (claim.sharedBatchOk) slots[p].sharedBatchOk = true;
				if (!myClaimedPlaces.includes(p)) myClaimedPlaces.push(p);
			} else {
				const heldPlace = heldPlaceByPid.get(claim.playerId);
				const fulfilledClaim = (heldPlace !== undefined && heldPlace <= p);
				if (!fulfilledClaim && !slots[p].otherClaims.some(e => e.playerId === claim.playerId)) {
					const entry = {
						playerId: claim.playerId,
						playerName: claim.playerName || `Hr\u00e1\u010d #${claim.playerId}`,
						place: p,
						partialFp: partialByPid.get(claim.playerId) || 0,
						sharedBatchOk: Boolean(claim.sharedBatchOk)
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
			myPlayerName,
			matchedGb: true,
			matchType: analysis.matchType,
			batchSize: analysis.batchSize || 1,
			batchPos: analysis.batchPos || 1,
			hasExplicitOffer: analysis.hasExplicitOffer,
			offerLabel: analysis.hasExplicitOffer ? formatPlacesCompact(analysis.offeredSet) : '',
			myClaimedPlaces,
			pendingOtherList,
			slots
		};
	}
