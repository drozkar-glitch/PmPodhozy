// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function saveAllySnapshot(ownerId, entityId, cityEntityId, curLevel, isGold, slotsCount, investedSum, totalFP, selfFp, selfPlace, isLocked, otherInvestors) {
		if (!ownerId || !entityId) return;
		ensureInspectedLoaded();
		const key = `${ownerId}_${entityId}`;
		inspectedGbs[key] = {
			cityEntityId: cityEntityId || '', level: curLevel, isGold: Boolean(isGold), slotsCount,
			invested: investedSum, total: totalFP, selfFp, selfPlace, lockedPlace: isLocked ? selfPlace : null,
			heldProfit: 0, compFps: otherInvestors.slice(0, 7).map(x => x.fp), snipes: [], ts: Date.now()
		};
		saveInspectedGbs();
		if (selfFp > 0) {
			knownSelfContribs[key] = {
				ownerId, entityId: parseInt(entityId, 10) || 0, cityEntityId: cityEntityId || '',
				buildingName: resolveBuildingName(cityEntityId, ''), level: curLevel,
				selfFp, selfPlace, seenProgress: investedSum, ts: Date.now()
			};
			saveKnownSelfContribs();
		}
	}

	function computeGuildOrAllyState(ctx) {
		const {
			boxMode, rel, ownerId, ownerName, entity, curLevel, isGold, slotsCount, goldCfg, copperCfg,
			shownMult, tolMult, activeSlots, baseRewardsByPlace, targetFp, minAcceptFp,
			investedSum, totalFP, actualRemaining, selfContribution, selfOrderPos, extInvestors, otherInvestors,
			hammerLockedPlaces
		} = ctx;

		const remainingWithoutSelf = actualRemaining + selfContribution;

		function isExtLockedAtIdx(eIdx) {
			const inv = extInvestors[eIdx];
			const nextFp = (eIdx + 1) < extInvestors.length ? extInvestors[eIdx + 1].fp : 0;
			return actualRemaining < ((inv.fp + 1) - nextFp);
		}

		const claimedPlacesByPid = boxMode === 'guild'
			? peekGuildClaimedPlacesByPlayer(ownerId, ownerName, entity, curLevel, slotsCount)
			: null;

		const slotHolder = {};
		let eIdx = 0;
		let myHeldSlot = null;
		let myHeldManualLock = false;
		for (const p of activeSlots) {
			slotHolder[p] = null;
			const baseMin = baseRewardsByPlace[p] || 0;
			while (eIdx < extInvestors.length) {
				const cand = extInvestors[eIdx];
				const lockedHere = isExtLockedAtIdx(eIdx);
				const manualLockHere = Boolean(hammerLockedPlaces && hammerLockedPlaces.has(p) && baseMin > 0 && cand.fp >= baseMin);
				const claimedHigherSlot = (!cand.isSelf && claimedPlacesByPid && cand.playerId > 0)
					? (claimedPlacesByPid.get(cand.playerId) || 0)
					: 0;
				const isPartialForHigherClaim = Boolean(
					claimedHigherSlot > 0 &&
					claimedHigherSlot < p &&
					!lockedHere &&
					!manualLockHere &&
					minAcceptFp[claimedHigherSlot] > 0 &&
					cand.fp < minAcceptFp[claimedHigherSlot]
				);
				if (isPartialForHigherClaim) {
					eIdx++;
					continue;
				}
				if (cand.fp >= minAcceptFp[p] || lockedHere || manualLockHere) {
					slotHolder[p] = cand;
					if (cand.isSelf) {
						myHeldSlot = p;
						if (manualLockHere) myHeldManualLock = true;
					}
					eIdx++;
				}
				break;
			}
		}

		const occupiedByOther = {};
		const usedOtherOrders = new Set();
		for (const p of activeSlots) {
			const h = slotHolder[p];
			if (h && !h.isSelf) { occupiedByOther[p] = h; usedOtherOrders.add(h.orderPos); }
			else occupiedByOther[p] = null;
		}
		const guildChat = boxMode === 'guild' ? resolveGuildChatDetails(ctx, occupiedByOther, myHeldSlot) : null;
		const strayOthers = otherInvestors.filter(inv => !usedOtherOrders.has(inv.orderPos));
		const maxStrayFp = strayOthers.length > 0 ? strayOthers[0].fp : 0;

		function checkPlaceSecurity(k, X, asNewOther) {
			const poolRem = asNewOther ? actualRemaining : remainingWithoutSelf;
			const comps = asNewOther ? extInvestors : otherInvestors;
			if (X <= 0) return { status: 'UNSECURED', missingFp: null };
			if (X >= poolRem) {
				return { status: 'LEVELS_GB', exceedsRemaining: X > poolRem, maxPossibleTopUp: Math.max(0, actualRemaining - 1) };
			}
			let sumNeed = 0;
			for (let j = 0; j < k; j++) {
				const comp = j < comps.length ? comps[j] : null;
				const cFp = comp ? comp.fp : 0;
				let n;
				if (cFp > X) n = 0;
				else if (cFp === X) {
					n = (!asNewOther && X === selfContribution && selfContribution > 0 && selfOrderPos < (comp ? comp.orderPos : Infinity)) ? 1 : 0;
				} else n = (X + 1) - cFp;
				if (j === k - 1 && n === 0) return { status: 'UNSECURED', missingFp: null };
				sumNeed += n;
			}
			const remAfter = poolRem - X;
			return remAfter < sumNeed ? { status: 'SECURED', missingFp: 0 } : { status: 'UNSECURED', missingFp: (remAfter - sumNeed) + 1 };
		}

		function solveMinLock(k, minX, maxX, asNewOther) {
			const poolRem = asNewOther ? actualRemaining : remainingWithoutSelf;
			let lo = Math.max(1, minX);
			let hi = Math.min(maxX, poolRem - 1);
			if (lo > hi || checkPlaceSecurity(k, hi, asNewOther).status !== 'SECURED') return null;
			while (lo < hi) {
				const mid = Math.floor((lo + hi) / 2);
				if (checkPlaceSecurity(k, mid, asNewOther).status === 'SECURED') hi = mid;
				else lo = mid + 1;
			}
			return lo;
		}

		const myHeldAlreadyLocked = Boolean(
			myHeldSlot !== null && checkPlaceSecurity(myHeldSlot, selfContribution, false).status === 'SECURED'
		);
		const fullTopUpFits = Boolean(
			myHeldSlot !== null && (targetFp[myHeldSlot] - selfContribution) <= Math.max(0, actualRemaining - 1)
		);
		const selfFullyDone = Boolean(
			myHeldSlot !== null && (
				myHeldManualLock ||
				selfContribution >= targetFp[myHeldSlot] ||
				(boxMode === 'ally' && selfContribution >= minAcceptFp[myHeldSlot]) ||
				(myHeldAlreadyLocked && (!fullTopUpFits || boxMode === 'ally' || selfContribution >= minAcceptFp[myHeldSlot]))
			)
		);
		const planSlots = activeSlots.filter(p => !slotHolder[p] || (p === myHeldSlot && !selfFullyDone));
		const plannedForSlot = {};
		let simRem = selfFullyDone ? actualRemaining : remainingWithoutSelf;
		let simUpperCap = Infinity;
		let usedSelfInSim = selfFullyDone;

		for (let idxF = 0; idxF < planSlots.length; idxF++) {
			const s = planSlots[idxF];
			for (const pAbove of activeSlots) {
				if (pAbove < s && slotHolder[pAbove]) {
					if (pAbove === myHeldSlot && !selfFullyDone) continue;
					const occ = slotHolder[pAbove];
					const capFromOcc = (!usedSelfInSim && selfContribution > 0 && selfOrderPos < occ.orderPos) ? (occ.fp - 1) : occ.fp;
					simUpperCap = Math.min(simUpperCap, capFromOcc);
				}
			}

			const fullT = targetFp[s];
			const capT = Math.min(fullT, simUpperCap);
			const slotSelfFp = (!usedSelfInSim && (s === myHeldSlot || myHeldSlot === null)) ? selfContribution : 0;
			const lowerFree = planSlots.slice(idxF + 1);
			const mAfter = lowerFree.length;
			const sumLowerFull = lowerFree.reduce((acc, lf) => acc + Math.min(targetFp[lf], capT), 0);

			if (simRem <= 1 || capT < 1 || capT < slotSelfFp) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: false, blockedClose: true };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			if (simRem >= capT + sumLowerFull + 1) {
				plannedForSlot[s] = { deposit: capT, fullTarget: fullT, reduced: capT < fullT, blockedClose: false };
				simRem -= capT;
				simUpperCap = Math.min(simUpperCap, capT);
				if (slotSelfFp > 0) usedSelfInSim = true;
				continue;
			}

			let minLock;
			if (idxF === 0) {
				minLock = solveMinLock(s, Math.max(1, slotSelfFp), Math.min(capT, simRem - 1), selfFullyDone);
			} else {
				const cChall = maxStrayFp < simUpperCap ? maxStrayFp : 0;
				const candLock = Math.max(1, slotSelfFp, cChall > 0 ? (cChall + 1) : 1, Math.floor((simRem + cChall + 1) / 2));
				minLock = candLock <= Math.min(capT, simRem - 1) ? candLock : null;
			}

			if (minLock === null) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: true, blockedClose: true };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			const idealX = Math.min(capT, simRem - sumLowerFull - 1);
			const maxKeepAllLower = Math.min(capT, simRem - mAfter - 1);
			const maxNoClose = Math.min(capT, simRem - 1);
			const chosenX = idealX >= minLock ? idealX : (minLock <= maxKeepAllLower ? minLock : (minLock <= maxNoClose ? minLock : 0));

			if (chosenX <= 0) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: true, blockedClose: true };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			plannedForSlot[s] = { deposit: chosenX, fullTarget: fullT, reduced: chosenX < fullT, blockedClose: false };
			simRem -= chosenX;
			simUpperCap = Math.min(simUpperCap, chosenX);
			if (slotSelfFp > 0) usedSelfInSim = true;
		}

		const rows = [];
		let selfHeldSec = null;
		for (const p of activeSlots) {
			if (occupiedByOther[p]) continue;
			const baseFp = baseRewardsByPlace[p] || 0;
			if (p === myHeldSlot && selfFullyDone) {
				const sec = checkPlaceSecurity(p, selfContribution, false);
				selfHeldSec = sec;
				rows.push({ place: p, rowType: 'SELF_HELD', baseFp, fullTarget: targetFp[p], effTarget: selfContribution, selfContribution, topUp: 0, sec });
				continue;
			}

			const pl = plannedForSlot[p];
			const effTarget = pl.deposit;
			const fullTarget = pl.fullTarget;

			if (p === myHeldSlot && (pl.blockedClose || selfContribution >= effTarget)) {
				const sec = checkPlaceSecurity(p, selfContribution, false);
				selfHeldSec = sec;
				rows.push({ place: p, rowType: 'SELF_HELD', baseFp, fullTarget, effTarget: selfContribution, selfContribution, topUp: 0, sec });
			} else if (myHeldSlot !== null && p > myHeldSlot) {
				const sec = pl.blockedClose ? { status: 'BLOCKED_CLOSE' } : checkPlaceSecurity(p, effTarget, true);
				rows.push({ place: p, rowType: 'LOWER_FREE', baseFp, fullTarget, effTarget, reduced: pl.reduced, blockedClose: pl.blockedClose, myHeldSlot, sec });
			} else if (pl.blockedClose || effTarget <= selfContribution) {
				rows.push({ place: p, rowType: 'BLOCKED_CLOSE', baseFp, fullTarget, effTarget: 0, actualRemaining, sec: { status: 'BLOCKED_CLOSE' } });
			} else {
				const topUp = effTarget - selfContribution;
				rows.push({
					place: p, rowType: 'AVAILABLE', baseFp, fullTarget, effTarget, reduced: pl.reduced,
					selfContribution, topUp, isSelfPartial: Boolean(selfContribution > 0 && (p === myHeldSlot || myHeldSlot === null)),
					sec: checkPlaceSecurity(p, effTarget, false)
				});
			}
		}

		if (boxMode === 'ally') {
			const selfRankNow = selfContribution > 0 ? (extInvestors.findIndex(x => x.isSelf) + 1) : null;
			saveAllySnapshot(ownerId, entity.id, entity.cityentity_id, curLevel, isGold, slotsCount, investedSum, totalFP, selfContribution, selfRankNow, selfHeldSec?.status === 'SECURED', otherInvestors);
		} else if (boxMode === 'guild' && myHeldSlot !== null && selfContribution > 0 && ownerId && entity?.id) {
			ensureInspectedLoaded();
			knownSelfContribs[`${ownerId}_${entity.id}`] = {
				ownerId,
				entityId: parseInt(entity.id, 10) || 0,
				cityEntityId: entity.cityentity_id || '',
				buildingName: resolveBuildingName(entity.cityentity_id, ''),
				level: curLevel,
				selfFp: selfContribution,
				selfPlace: myHeldSlot,
				seenProgress: investedSum,
				ts: Date.now()
			};
			saveKnownSelfContribs();
		}

		return { boxMode, rel, lockedLevel: false, ownerId, ownerName, isGold, goldCfg, copperCfg, targetMult: shownMult, tolMult, selfContribution, actualRemaining, guildChat, rows };
	}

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
