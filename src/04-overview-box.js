// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function solveBestCaseLockTotal(k, remainingWithoutSelf, selfFp, compFps) {
		if (remainingWithoutSelf <= 0) return null;

		function needToBeat(idx, X) {
			const cFp = idx < compFps.length ? compFps[idx] : 0;
			return cFp >= X ? 0 : ((X + 1) - cFp);
		}

		function sumNeed(X) {
			let s = 0;
			for (let j = 0; j < k; j++) {
				const n = needToBeat(j, X);
				if (j === k - 1 && n === 0) return 0;
				s += n;
			}
			return s;
		}

		function isLocked(X) {
			if (X < 1 || X > remainingWithoutSelf) return false;
			const sn = sumNeed(X);
			return sn > 0 && (remainingWithoutSelf - X) < sn;
		}

		if (!isLocked(remainingWithoutSelf)) return null;

		let lo = Math.max(1, selfFp);
		let hi = remainingWithoutSelf;
		while (lo < hi) {
			const mid = Math.floor((lo + hi) / 2);
			if (isLocked(mid)) hi = mid;
			else lo = mid + 1;
		}
		return lo;
	}

	function evaluateOverviewRows(playerId, rawRows) {
		ensureInspectedLoaded();
		const { minFp, minPct } = getMinProfitSettings();
		const copperBoostPct = getMyBoostPct('copper');
		const goldBoostPct = getMyBoostPct('gold');
		const copperMult = 1 + (copperBoostPct / 100);
		const goldMult = 1 + (goldBoostPct / 100);
		const roundFn = (FH.Main && typeof FH.Main.round === 'function') ? FH.Main.round : Math.round;

		const candidates = [];
		const heldRows = [];
		const unchangedIdleRows = [];
		const otherOpenRows = [];
		const alertKeys = [];
		let openCount = 0;
		let changedCount = 0;

		for (const r of rawRows) {
			if (!r || !r.isOpen || r.maxProgress <= 0 || r.currentProgress >= r.maxProgress) continue;
			openCount++;

			const level = r.level;
			const targetLevel = level + 1;
			const curProg = r.currentProgress;
			const maxProg = r.maxProgress;
			const remainingFp = maxProg - curProg;

			const snapKey = `${playerId}_${r.entityId}`;
			const snap = inspectedGbs[snapKey] || null;
			const thContrib = knownSelfContribs[snapKey] || null;
			const isSameLevel = Boolean(snap && snap.level === level);
			const isSameThLevel = Boolean(thContrib && thContrib.level === level);

			const isGold = isGoldTierForLevel(r.cityEntityId, level, r.tierRaw || (isSameLevel && snap?.isGold ? 'gold' : ''), false, null);
			const slotsCount = (isSameLevel && snap?.slotsCount) ? snap.slotsCount : (isGold ? 7 : ((level === 100 && canBuildingHaveGoldTier(r.cityEntityId)) ? 7 : 5));
			const myMult = isGold ? goldMult : copperMult;
			const baseRewards = getBaseRewardsForLevel(r.cityEntityId, level, maxProg, isGold, slotsCount);
			const grossRewards = baseRewards.map(b => b > 0 ? roundFn(b * myMult) : 0);

			const knownSelfFp = isSameLevel ? (snap.selfFp || 0) : (isSameThLevel ? (thContrib.selfFp || 0) : 0);
			const prevSelfPlace = isSameLevel ? snap.selfPlace : (isSameThLevel ? thContrib.selfPlace : null);
			const liveSelfPlace = (r.playerRank !== undefined && r.playerRank !== null && r.playerRank > 0)
				? r.playerRank
				: prevSelfPlace;
			const rankDropped = Boolean(
				prevSelfPlace !== null && r.playerRank !== undefined && r.playerRank !== null && r.playerRank > prevSelfPlace
			);
			const hasSelfInGb = Boolean(knownSelfFp > 0 || (r.playerRank !== undefined && r.playerRank !== null && r.playerRank > 0));

			const isExactUnchanged = Boolean(isSameLevel && snap.invested === curProg && !rankDropped);
			const hasChangedSinceSnap = Boolean(
				(snap && (!isSameLevel || snap.invested !== curProg || rankDropped)) ||
				(!isSameLevel && isSameThLevel && thContrib.seenProgress !== curProg)
			);
			const deltaFp = isSameLevel && snap
				? (curProg - snap.invested)
				: (isSameThLevel && thContrib ? (curProg - thContrib.seenProgress) : curProg);

			if (hasChangedSinceSnap) changedCount++;

			if (isExactUnchanged) {
				if (snap.selfFp > 0 && snap.selfPlace !== null) {
					const curHeldPl = liveSelfPlace || snap.selfPlace;
					const exactLck = snap.lockedPlace !== null && snap.lockedPlace === curHeldPl;
					heldRows.push({
						entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp,
						heldPlace: curHeldPl, isLocked: exactLck, minLockedPlace: snap.lockedPlace,
						selfFp: snap.selfFp, heldProfit: snap.heldProfit || 0, needsRecheck: false, deltaFp: 0, rankDropped: false
					});
				}

				const qualifyingSnapSnipes = Array.isArray(snap.snipes)
					? snap.snipes.filter(s =>
						(snap.lockedPlace === null || s.place < snap.lockedPlace) &&
						meetsOverviewThreshold(s.safeTotal || s.topUp, s.netProfit, minFp, minPct)
					)
					: [];

				if (qualifyingSnapSnipes.length > 0) {
					const best = qualifyingSnapSnipes.reduce((a, b) => (b.netProfit > a.netProfit ? b : a), qualifyingSnapSnipes[0]);
					const placesLabel = qualifyingSnapSnipes.length > 1
						? `P${qualifyingSnapSnipes[0].place}\u2013P${qualifyingSnapSnipes[qualifyingSnapSnipes.length - 1].place}`
						: `P${qualifyingSnapSnipes[0].place}`;
					candidates.push({
						entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp,
						checkState: 'VERIFIED_OPEN', placesLabel, minLock: best.topUp, bestProfit: best.netProfit,
						spotLines: qualifyingSnapSnipes.map(s => `P${s.place}: z\u00e1mek ${FH.HTML.Format(s.topUp)} BV (\u010dist\u00fd +${FH.HTML.Format(s.netProfit)} BV)${s.levelsGb || s.topUp >= remainingFp ? ' \u26A0\uFE0F zav\u0159e VB' : ''}`)
					});
					alertKeys.push(`V_${r.entityId}_${level}_${best.topUp}`);
				} else if (!(snap.selfFp > 0 && snap.selfPlace !== null)) {
					unchangedIdleRows.push({
						entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp
					});
				}
				continue;
			}

			const lockedPlaceNow = (isSameLevel && snap) ? snap.lockedPlace : null;
			const curHeldNow = liveSelfPlace || (isSameLevel && snap ? snap.selfPlace : null);
			const exactLockedAfterChange = Boolean(lockedPlaceNow !== null && (curHeldNow === null || curHeldNow >= lockedPlaceNow));
			if (lockedPlaceNow !== null && exactLockedAfterChange) {
				const effPl = lockedPlaceNow;
				const effProf = (snap.lockedProfit !== undefined && effPl === snap.lockedPlace) ? snap.lockedProfit : (snap.heldProfit || 0);
				heldRows.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					heldPlace: effPl, isLocked: true, minLockedPlace: lockedPlaceNow, selfFp: snap.selfFp,
					heldProfit: effProf, needsRecheck: false, deltaFp, rankDropped: false
				});
				if (lockedPlaceNow === 1) continue;
			} else if (hasSelfInGb) {
				const estPlace = liveSelfPlace || 1;
				const estGross = grossRewards[estPlace - 1] || 0;
				const estProfit = knownSelfFp > 0 ? (estGross - knownSelfFp) : 0;
				heldRows.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					heldPlace: liveSelfPlace, isLocked: false, minLockedPlace: lockedPlaceNow, selfFp: knownSelfFp,
					heldProfit: estProfit, needsRecheck: true, deltaFp, rankDropped
				});
			}

			const knownCompFps = (isSameLevel && snap && Array.isArray(snap.compFps)) ? snap.compFps : [];
			const remWithoutSelf = remainingFp + knownSelfFp;
			const maxCheckPlace = lockedPlaceNow !== null ? (lockedPlaceNow - 1) : grossRewards.length;
			const viableSpots = [];
			let selfLockOption = null;
			let prevLockTotal = null;

			for (let idx = 0; idx < maxCheckPlace; idx++) {
				const place = idx + 1;
				const gross = grossRewards[idx] || 0;
				if (gross <= 0) continue;

				const safeTotal = solveBestCaseLockTotal(place, remWithoutSelf, knownSelfFp, knownCompFps);
				if (safeTotal === null) continue;
				if (prevLockTotal !== null && safeTotal === prevLockTotal) continue;
				prevLockTotal = safeTotal;

				const topUp = Math.max(0, safeTotal - knownSelfFp);
				const maxProfit = gross - safeTotal;
				const levelsWarn = topUp >= remainingFp ? ' \u26A0\uFE0F zav\u0159e VB' : '';

				if (hasSelfInGb && !exactLockedAfterChange && liveSelfPlace === place && maxProfit >= 0) {
					selfLockOption = { place, topUp, safeTotal, maxProfit, levelsWarn };
				}
				if (topUp > 0 && meetsOverviewThreshold(safeTotal, maxProfit, minFp, minPct)) {
					viableSpots.push({ place, minLock: topUp, safeTotal, maxProfit, levelsWarn });
				}
			}

			if (viableSpots.length > 0) {
				const placesLabel = viableSpots.length > 1
					? `P${viableSpots[0].place}\u2013P${viableSpots[viableSpots.length - 1].place}`
					: `P${viableSpots[0].place}`;
				candidates.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					checkState: hasChangedSinceSnap ? 'CHANGED' : 'NEW',
					levelChanged: Boolean(snap && !isSameLevel), deltaFp,
					isMultiPlace: viableSpots.length > 1, placesLabel,
					minLock: viableSpots[0].minLock, bestProfit: viableSpots[0].maxProfit,
					spotLines: viableSpots.slice(0, 3).map(v =>
						(knownSelfFp > 0
							? `P${v.place}: doplatek od ${FH.HTML.Format(v.minLock)} BV (a\u017e +${FH.HTML.Format(v.maxProfit)} BV)`
							: `P${v.place}: od ${FH.HTML.Format(v.minLock)} BV (a\u017e +${FH.HTML.Format(v.maxProfit)} BV)`) + v.levelsWarn
					)
				});
				alertKeys.push(`C_${r.entityId}_${level}_${curProg}`);
			} else if (hasSelfInGb && lockedPlaceNow === null) {
				const placeLbl = liveSelfPlace ? `P${liveSelfPlace}` : 'tv\u016fj n\u00e1hoz';
				const lines = [];
				if (rankDropped) lines.push(`\u26A0\uFE0F Posun po\u0159ad\u00ed z P${prevSelfPlace} na P${liveSelfPlace}!`);
				if (selfLockOption) {
					lines.push(`Lze pojistit P${selfLockOption.place}: doplatek od ${FH.HTML.Format(selfLockOption.topUp)} BV (+${FH.HTML.Format(selfLockOption.maxProfit)} BV)`);
				} else if (knownSelfFp > 0) {
					lines.push(`Tv\u016fj nepoji\u0161t\u011bn\u00fd vklad: ${FH.HTML.Format(knownSelfFp)} BV \u2014 otev\u0159i pro kontrolu`);
				} else {
					lines.push(`M\u00e1\u0161 zde aktivn\u00ed n\u00e1hoz (${placeLbl}) \u2014 otev\u0159i pro na\u010dten\u00ed a kontrolu`);
				}
				candidates.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					checkState: 'WATCH_SELF', levelChanged: false, deltaFp,
					isMultiPlace: false, placesLabel: placeLbl,
					minLock: selfLockOption ? selfLockOption.topUp : 0,
					bestProfit: selfLockOption ? selfLockOption.maxProfit : 0,
					spotLines: lines
				});
				alertKeys.push(`W_${r.entityId}_${level}_${curProg}_${liveSelfPlace || 0}`);
			} else {
				const p1Gross = grossRewards[0] || 0;
				const maxAllowedX = computeMaxTargetForLimit(p1Gross, minFp, minPct);
				const c0 = knownCompFps[0] || 0;
				const missingForP1 = (maxAllowedX >= Math.max(1, knownSelfFp) && maxAllowedX > c0)
					? Math.max(1, remWithoutSelf - (2 * maxAllowedX - c0))
					: null;
				otherOpenRows.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					hasChangedSinceSnap, deltaFp, missingForP1
				});
			}
		}

		otherOpenRows.sort((a, b) => (a.missingForP1 ?? 999999999) - (b.missingForP1 ?? 999999999));

		return {
			isFavoriteAlly: false, minFp, minPct, copperBoostPct, goldBoostPct, openCount, changedCount,
			candidates, heldRows, unchangedIdleRows, otherOpenRows, alertKeys
		};
	}
