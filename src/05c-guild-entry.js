// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function computeOwnOrGuildData() {
		const gb = FH.Main?.CurrentGB;
		const entity = gb?.Entity;
		const rankings = gb?.Rankings;
		if (!entity || !Array.isArray(rankings)) return null;
		if (isViewingOtherGbLevel(gb, entity)) return null;

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (entry && entry.player) recordPlayerObj(entry.player, null, 'ranking');
		}

		const ownerId = parseInt(entity.player_id, 10);
		if (!ownerId || Number.isNaN(ownerId)) return null;

		const isOwnGb = Boolean(FH.Player?.ID && ownerId === parseInt(FH.Player.ID, 10));
		const rel = isOwnGb ? { allowed: false, reason: 'self' } : evaluateOwnerRelation(ownerId);
		const isGuildGb = !isOwnGb && (rel.reason === 'guild' || rel.reason === 'guild_cached');
		const isAllyGb = !isOwnGb && !isGuildGb && Boolean(rel.isFavorite || isFavoritePlayer(ownerId));
		if (!isOwnGb && !isGuildGb && !isAllyGb) return null;

		const boxMode = isOwnGb ? 'own' : (isGuildGb ? 'guild' : 'ally');
		const curLevel = parseInt(entity.level, 10) || 0;
		const maxLevel = getLiveEntityMaxLevel(entity, isOwnGb);
		const isGold = isGoldTierForLevel(entity.cityentity_id, curLevel, gb.Tier || entity.tier, true, rankings);
		const slotsCount = getSlotsCountForGb(entity.cityentity_id, curLevel, isGold, true, rankings);

		const goldCfg = isGold ? getGoldMultiplierConfig(isOwnGb) : null;
		const copperCfg = !isGold ? (isOwnGb ? getOwnCopperModeConfig() : getGuildCopperModeConfig()) : null;
		const useTable = Boolean(isGold ? goldCfg?.useTable : copperCfg?.useTable);
		const myPersonalPct = isGold
			? Math.max(0, Math.round((getMyGoldMultWithFallback() - 1) * 10000) / 100)
			: (getMyBoostPct('copper') || 100);
		const fallbackMult = isGold ? goldCfg.activeMult : copperCfg.activeMult;
		const tolMult = isGold
			? (isOwnGb ? goldCfg.tolMult : (isAllyGb ? (goldCfg.mode === '1.5' ? 1.5 : (goldCfg.mode === '1.2' ? 1.2 : 1.1)) : goldCfg.tolMult))
			: (isOwnGb ? copperCfg.tolMult : (isAllyGb ? 1.9 : 1.99));
		const ownerName = playerMeta.get(ownerId)?.name || FH.Players?.Dict?.[ownerId]?.PlayerName || `Hr\u00e1\u010d #${ownerId}`;

		if (maxLevel > 0 && curLevel >= maxLevel) {
			return { boxMode, rel, lockedLevel: true, ownerId, ownerName, isGold, goldCfg, copperCfg, useOwnTable: useTable, targetMult: fallbackMult, tolMult };
		}

		const totalFP = parseInt(entity.state?.forge_points_for_level_up, 10) || 0;
		if (totalFP <= 0) return null;

		let investedSum = 0;
		let selfContribution = 0;
		let selfOrderPos = Infinity;
		const extInvestors = [];
		const otherInvestors = [];
		const baseRewardsByPlace = {};
		const hasAnyRewardByPlace = {};

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (!entry) continue;
			const fp = parseInt(entry.forge_points, 10) || 0;
			investedSum += fp;

			const rankNum = (entry.rank !== undefined && entry.rank !== null) ? parseInt(entry.rank, 10) : null;
			if (rankNum !== null && rankNum >= 1 && rankNum <= slotsCount && entry.reward) {
				const spAmt = parseInt(entry.reward.strategy_point_amount, 10);
				baseRewardsByPlace[rankNum] = Number.isNaN(spAmt) ? 0 : roundFpVal(spAmt);
				const meds = parseInt(entry.reward.resources?.medals, 10) || 0;
				const hasBp = Array.isArray(entry.reward.blueprintRewards) && entry.reward.blueprintRewards.length > 0;
				if (baseRewardsByPlace[rankNum] > 0 || meds > 0 || hasBp) hasAnyRewardByPlace[rankNum] = true;
			}

			const pid = entry.player?.player_id !== undefined ? parseInt(entry.player.player_id, 10) : null;
			const isSelfEntry = Boolean(entry.player?.is_self || (pid !== null && pid === FH.Player?.ID));
			const isOwnerEntry = (pid !== null && pid === ownerId);
			const isDeletedEntry = (rankNum === null || rankNum < 0) && !isOwnerEntry && !isSelfEntry;
			if (isOwnerEntry || isDeletedEntry) continue;

			if (fp > 0) extInvestors.push({ fp, orderPos: idx, playerId: pid, isSelf: isSelfEntry });
			if (isSelfEntry) {
				selfContribution += fp;
				if (fp > 0 && idx < selfOrderPos) selfOrderPos = idx;
				continue;
			}
			if (fp > 0) otherInvestors.push({ fp, orderPos: idx, playerId: pid });
		}

		const fallbackRewards = getBaseRewardsForLevel(entity.cityentity_id, curLevel, totalFP, isGold, slotsCount);
		for (let p = 1; p <= slotsCount; p++) {
			if (baseRewardsByPlace[p] === undefined) baseRewardsByPlace[p] = fallbackRewards[p - 1] || 0;
		}

		const gbKey = `${entity.id}_${curLevel}`;
		const isManualTableOverride = manualTableOverrideGbKey === gbKey;
		const tableSlots = useTable ? readOwnPartTableSlots(gbKey, slotsCount, baseRewardsByPlace, fallbackMult) : null;
		const guildThreadRate = (boxMode === 'guild' && useTable && !isManualTableOverride)
			? peekGuildThreadRateForGb(ownerId, ownerName, entity, curLevel, isGold, slotsCount)
			: null;
		const activeSlots = [];
		const targetFp = {};
		const minAcceptFp = {};
		const slotPctMap = {};
		let shownMult = fallbackMult;

		for (let p = 1; p <= slotsCount; p++) {
			const bFp = baseRewardsByPlace[p] || 0;
			if (!(bFp > 0 || hasAnyRewardByPlace[p])) {
				targetFp[p] = 0; minAcceptFp[p] = 0; continue;
			}
			if (isOwnGb) {
				if (tableSlots && tableSlots[p]) {
					targetFp[p] = bFp > 0 ? tableSlots[p].depositFp : 1;
					slotPctMap[p] = tableSlots[p].pct;
					minAcceptFp[p] = tolMult !== null
						? (bFp > 0 ? Math.min(targetFp[p], roundFpVal(bFp * tolMult)) : 1)
						: targetFp[p];
				} else {
					targetFp[p] = bFp > 0 ? roundFpVal(bFp * fallbackMult) : 1;
					minAcceptFp[p] = (bFp > 0 && tolMult !== null) ? Math.min(targetFp[p], roundFpVal(bFp * tolMult)) : targetFp[p];
					slotPctMap[p] = Math.round((fallbackMult - 1) * 10000) / 100;
				}
				activeSlots.push(p);
			} else {
				const defaultCopperTol = isAllyGb ? 90 : 99;
				const defaultGoldTol = isAllyGb ? 10 : 20;
				let myPct;
				let tolPct;
				if (tableSlots && tableSlots[p]) {
					const useThreadPct = Boolean(guildThreadRate && typeof guildThreadRate.pct === 'number');
					const tPct = useThreadPct ? guildThreadRate.pct : tableSlots[p].pct;
					myPct = isManualTableOverride ? tPct : Math.max(tPct, myPersonalPct);
					tolPct = isGold
						? ((useThreadPct && tPct >= 49) ? tPct : Math.min(defaultGoldTol, tPct))
						: Math.min(defaultCopperTol, tPct);
				} else {
					myPct = Math.round((fallbackMult - 1) * 10000) / 100;
					tolPct = Math.round((tolMult - 1) * 10000) / 100;
				}
				if (activeSlots.length === 0) shownMult = 1 + (myPct / 100);
				slotPctMap[p] = myPct;
				const fullVal = bFp > 0 ? Math.max(1, roundFpVal(bFp * (1 + (myPct / 100)))) : 1;
				const tolVal = bFp > 0 ? Math.max(1, roundFpVal(bFp * (1 + (tolPct / 100)))) : 1;
				targetFp[p] = fullVal;
				minAcceptFp[p] = Math.min(fullVal, tolVal);
				activeSlots.push(p);
			}
		}

		extInvestors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		otherInvestors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		const actualRemaining = Math.max(0, totalFP - investedSum);
		const hammerLockedPlaces = getHammerLockedPlacesSet(ownerId, entity.id, curLevel);

		if (isOwnGb) {
			const hammerOpts = readHammerOwnOptions(slotsCount);
			return computeOwnGbInsuranceState(activeSlots, extInvestors, targetFp, minAcceptFp, slotPctMap, actualRemaining, isGold, goldCfg, copperCfg, useTable, fallbackMult, tolMult, baseRewardsByPlace, hammerLockedPlaces, hammerOpts);
		}
		return computeGuildOrAllyState({
			boxMode, rel, ownerId, ownerName, entity, curLevel, isGold, slotsCount, goldCfg, copperCfg,
			shownMult, tolMult, activeSlots, baseRewardsByPlace, targetFp, minAcceptFp,
			investedSum, totalFP, actualRemaining, selfContribution, selfOrderPos, extInvestors, otherInvestors,
			hammerLockedPlaces
		});
	}
