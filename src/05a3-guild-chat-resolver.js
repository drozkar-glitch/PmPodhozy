// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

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
			batchSize: analysis.batchSize || 1,
			batchPos: analysis.batchPos || 1,
			hasExplicitOffer: analysis.hasExplicitOffer,
			offerLabel: analysis.hasExplicitOffer ? formatPlacesCompact(analysis.offeredSet) : '',
			myClaimedPlaces,
			pendingOtherList,
			slots
		};
	}
