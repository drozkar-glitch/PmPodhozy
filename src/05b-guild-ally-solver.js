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

		const gbIdentityKey = `${ownerId}_${entity.id}_${curLevel}`;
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

		function isSlotUnoffered(slotNum) {
			return Boolean(
				boxMode === 'guild' &&
				guildChat &&
				guildChat.matchedGb &&
				guildChat.hasExplicitOffer &&
				guildChat.slots &&
				guildChat.slots[slotNum]?.isUnoffered
			);
		}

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
			const rawLowerFree = planSlots.slice(idxF + 1);
			const lowerFree = isSlotUnoffered(s) ? rawLowerFree : rawLowerFree.filter(lf => !isSlotUnoffered(lf));
			const mAfter = lowerFree.length;
			const sumLowerFull = lowerFree.reduce((acc, lf) => acc + Math.min(targetFp[lf], capT), 0);

			if (simRem <= 1 || capT < 1 || capT < slotSelfFp) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: false, blockedClose: true, blockedOvertake: false };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			if (simRem >= capT + sumLowerFull + 1) {
				plannedForSlot[s] = { deposit: capT, fullTarget: fullT, reduced: capT < fullT, blockedClose: false, blockedOvertake: false };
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
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: true, blockedClose: true, blockedOvertake: false };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			const idealX = Math.min(capT, simRem - sumLowerFull - 1);
			const maxKeepAllLower = Math.min(capT, simRem - mAfter - 1);
			const maxNoClose = Math.min(capT, simRem - 1);
			const chosenX = idealX >= minLock ? idealX : (minLock <= maxKeepAllLower ? minLock : (minLock <= maxNoClose ? minLock : 0));

			if (chosenX <= 0) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: true, blockedClose: true, blockedOvertake: false };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			plannedForSlot[s] = { deposit: chosenX, fullTarget: fullT, reduced: chosenX < fullT, blockedClose: false, blockedOvertake: false };
			simRem -= chosenX;
			simUpperCap = Math.min(simUpperCap, chosenX);
			if (slotSelfFp > 0) usedSelfInSim = true;
		}

		const fullPlanForSlot = {};
		let fullWouldCloseSlot = null;
		let overtakeHigherSlot = null;
		for (let idxF = 0; idxF < planSlots.length; idxF++) {
			const s = planSlots[idxF];
			const fullT = targetFp[s];
			const isLowerAfterSelf = Boolean(myHeldSlot !== null && s > myHeldSlot);
			const slotSelfFp = (!selfFullyDone && !isLowerAfterSelf && (s === myHeldSlot || myHeldSlot === null)) ? selfContribution : 0;
			const slotPoolRem = (selfFullyDone || isLowerAfterSelf) ? actualRemaining : remainingWithoutSelf;
			let minUpperOccFp = Infinity;
			let minUpperOccPlace = null;
			for (const pAbove of activeSlots) {
				if (pAbove < s && slotHolder[pAbove]) {
					if (pAbove === myHeldSlot && !selfFullyDone) continue;
					const occ = slotHolder[pAbove];
					const capFromOcc = (!selfFullyDone && !isLowerAfterSelf && selfContribution > 0 && selfOrderPos < occ.orderPos) ? (occ.fp - 1) : occ.fp;
					if (capFromOcc < minUpperOccFp) {
						minUpperOccFp = capFromOcc;
						minUpperOccPlace = pAbove;
					}
				}
			}
			if (slotPoolRem <= 1 || fullT >= slotPoolRem) {
				fullPlanForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: false, blockedClose: true, blockedOvertake: false };
				if (fullWouldCloseSlot === null && !isSlotUnoffered(s)) fullWouldCloseSlot = s;
			} else if (fullT > minUpperOccFp) {
				fullPlanForSlot[s] = {
					deposit: slotSelfFp, fullTarget: fullT, reduced: false,
					blockedClose: false, blockedOvertake: true,
					blockedHigherPlace: minUpperOccPlace, blockedHigherFp: minUpperOccFp
				};
				if (overtakeHigherSlot === null && !isSlotUnoffered(s)) overtakeHigherSlot = s;
			} else {
				fullPlanForSlot[s] = { deposit: fullT, fullTarget: fullT, reduced: false, blockedClose: false, blockedOvertake: false };
			}
		}

		const hasRestrictedChatOffer = Boolean(
			boxMode === 'guild' && guildChat && guildChat.matchedGb && guildChat.hasExplicitOffer &&
			activeSlots.some(p => !isSlotUnoffered(p))
		);
		const relevantPlanSlots = hasRestrictedChatOffer
			? planSlots.filter(s => !isSlotUnoffered(s))
			: planSlots;
		const poolForOverfundCheck = (myHeldSlot !== null && !selfFullyDone && relevantPlanSlots.includes(myHeldSlot))
			? remainingWithoutSelf
			: actualRemaining;
		const sumRelevantFull = relevantPlanSlots.reduce((acc, s) => acc + (targetFp[s] || 0), 0);
		const overfundedMissingFp = relevantPlanSlots.length > 0
			? Math.max(0, (sumRelevantFull + 1) - poolForOverfundCheck)
			: 0;
		const isOverfunded = Boolean(
			boxMode === 'guild' &&
			relevantPlanSlots.length > 0 &&
			(overfundedMissingFp > 0 || overtakeHigherSlot !== null || fullWouldCloseSlot !== null)
		);
		const reduceEnabled = (boxMode === 'guild') ? (guildReduceEnabledGbKey === gbIdentityKey) : true;
		const activePlan = reduceEnabled ? plannedForSlot : fullPlanForSlot;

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

			const pl = activePlan[p];
			const effTarget = pl.deposit;
			const fullTarget = pl.fullTarget;

			if (p === myHeldSlot && (pl.blockedClose || pl.blockedOvertake || selfContribution >= effTarget)) {
				const sec = checkPlaceSecurity(p, selfContribution, false);
				selfHeldSec = sec;
				rows.push({ place: p, rowType: 'SELF_HELD', baseFp, fullTarget, effTarget: selfContribution, selfContribution, topUp: 0, sec });
			} else if (myHeldSlot !== null && p > myHeldSlot) {
				const sec = pl.blockedClose
					? { status: 'BLOCKED_CLOSE' }
					: (pl.blockedOvertake ? { status: 'BLOCKED_OVERTAKE', higherPlace: pl.blockedHigherPlace } : checkPlaceSecurity(p, effTarget, true));
				rows.push({
					place: p, rowType: 'LOWER_FREE', baseFp, fullTarget, effTarget,
					reduced: pl.reduced, blockedClose: pl.blockedClose, blockedOvertake: pl.blockedOvertake,
					blockedHigherPlace: pl.blockedHigherPlace, myHeldSlot, sec
				});
			} else if (pl.blockedOvertake) {
				rows.push({
					place: p, rowType: 'BLOCKED_OVERTAKE', baseFp, fullTarget, effTarget: 0,
					blockedHigherPlace: pl.blockedHigherPlace, blockedHigherFp: pl.blockedHigherFp,
					sec: { status: 'BLOCKED_OVERTAKE', higherPlace: pl.blockedHigherPlace }
				});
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

		return {
			boxMode, rel, lockedLevel: false, gbIdentityKey, ownerId, ownerName, isGold, goldCfg, copperCfg,
			targetMult: shownMult, tolMult, selfContribution, actualRemaining, guildChat,
			isOverfunded, overfundedMissingFp, fullWouldCloseSlot, overtakeHigherSlot, reduceEnabled, rows
		};
	}
