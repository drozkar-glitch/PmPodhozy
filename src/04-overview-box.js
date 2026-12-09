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

			const isGold = isGoldTierForLevel(r.cityEntityId, level, r.tierRaw);
			const myMult = isGold ? goldMult : copperMult;
			const baseRewards = getBaseRewardsForLevel(r.cityEntityId, level, maxProg, isGold);
			const grossRewards = baseRewards.map(b => b > 0 ? roundFn(b * myMult) : 0);

			const snapKey = `${playerId}_${r.entityId}`;
			const snap = inspectedGbs[snapKey] || null;
			const thContrib = knownSelfContribs[snapKey] || null;
			const isSameLevel = Boolean(snap && snap.level === level);
			const isSameThLevel = Boolean(thContrib && thContrib.level === level);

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

			// 1. Uz zkontrolovano beze zmeny od minuleho otevreni
			if (isExactUnchanged) {
				if (snap.selfFp > 0 && snap.selfPlace !== null) {
					heldRows.push({
						entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp,
						heldPlace: liveSelfPlace || snap.selfPlace, isLocked: snap.lockedPlace !== null,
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
						entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp,
						checkState: 'VERIFIED_OPEN', placesLabel, minLock: best.topUp, bestProfit: best.netProfit,
						spotLines: qualifyingSnapSnipes.map(s => `P${s.place}: z\u00e1mek ${FH.HTML.Format(s.topUp)} BV (\u010dist\u00fd +${FH.HTML.Format(s.netProfit)} BV)`)
					});
					alertKeys.push(`V_${r.entityId}_${level}_${best.topUp}`);
				} else if (!(snap.selfFp > 0 && snap.selfPlace !== null)) {
					unchangedIdleRows.push({
						entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp
					});
				}
				continue;
			}

			// 2. Zamknute misto v aktualni urovni: P1 = hotovo; P2..P7 = stale kontrolovat vyssi mista P1..P(lockedPlace - 1)
			const lockedPlaceNow = (isSameLevel && snap) ? snap.lockedPlace : null;
			if (lockedPlaceNow !== null) {
				heldRows.push({
					entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					heldPlace: lockedPlaceNow, isLocked: true, selfFp: snap.selfFp,
					heldProfit: snap.heldProfit || 0, needsRecheck: false, deltaFp, rankDropped: false
				});
				if (lockedPlaceNow === 1) continue;
			} else if (hasSelfInGb) {
				const estPlace = liveSelfPlace || 1;
				const estGross = grossRewards[estPlace - 1] || 0;
				const estProfit = knownSelfFp > 0 ? (estGross - knownSelfFp) : 0;
				heldRows.push({
					entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					heldPlace: liveSelfPlace, isLocked: false, selfFp: knownSelfFp,
					heldProfit: estProfit, needsRecheck: true, deltaFp, rankDropped
				});
			}

			// 3. Propocty pro neoverenou nebo zmenenou budovu (vcetne vyssich pozic a vlastniho nepojisteneho nahozu)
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

				if (!isSameLevel && idx > 0) {
					const minP1 = Math.max(1, Math.ceil(remainingFp / 2));
					if (curProg < idx * minP1) continue;
				}

				let safeTotal = solveBestCaseLockTotal(place, remWithoutSelf, knownSelfFp, knownCompFps);
				if (safeTotal === null) continue;
				if (!isSameLevel && idx > 0) safeTotal = Math.max(safeTotal, Math.ceil(remainingFp / 2));
				if (prevLockTotal !== null && safeTotal === prevLockTotal) continue;
				prevLockTotal = safeTotal;

				const topUp = Math.max(0, safeTotal - knownSelfFp);
				const maxProfit = gross - safeTotal;

				if (hasSelfInGb && lockedPlaceNow === null && liveSelfPlace === place && maxProfit >= 0) {
					selfLockOption = { place, topUp, safeTotal, maxProfit };
				}
				if (topUp > 0 && meetsOverviewThreshold(safeTotal, maxProfit, minFp, minPct)) {
					viableSpots.push({ place, minLock: topUp, safeTotal, maxProfit });
				}
			}

			if (viableSpots.length > 0) {
				const placesLabel = viableSpots.length > 1
					? `P${viableSpots[0].place}\u2013P${viableSpots[viableSpots.length - 1].place}`
					: `P${viableSpots[0].place}`;
				candidates.push({
					entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					checkState: hasChangedSinceSnap ? 'CHANGED' : 'NEW',
					levelChanged: Boolean(snap && !isSameLevel), deltaFp,
					isMultiPlace: viableSpots.length > 1, placesLabel,
					minLock: viableSpots[0].minLock, bestProfit: viableSpots[0].maxProfit,
					spotLines: viableSpots.slice(0, 3).map(v =>
						knownSelfFp > 0
							? `P${v.place}: doplatek od ${FH.HTML.Format(v.minLock)} BV (a\u017e +${FH.HTML.Format(v.maxProfit)} BV)`
							: `P${v.place}: od ${FH.HTML.Format(v.minLock)} BV (a\u017e +${FH.HTML.Format(v.maxProfit)} BV)`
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
					entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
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
					entityId: r.entityId, buildingName: r.buildingName, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					hasChangedSinceSnap, deltaFp, missingForP1
				});
			}
		}

		otherOpenRows.sort((a, b) => (a.missingForP1 ?? 999999999) - (b.missingForP1 ?? 999999999));

		return {
			minFp, minPct, copperBoostPct, goldBoostPct, openCount, changedCount,
			candidates, heldRows, unchangedIdleRows, otherOpenRows, alertKeys
		};
	}

	function normalizeOverviewFromGbList(rowsArr, fallbackPlayerId) {
		const firstPlayer = Array.isArray(rowsArr) && rowsArr[0]?.player ? rowsArr[0].player : null;
		if (firstPlayer) recordPlayerObj(firstPlayer, null, 'overview');
		const playerId = parseInt(firstPlayer?.player_id ?? fallbackPlayerId, 10);
		if (!playerId || Number.isNaN(playerId)) return null;

		const mapped = (Array.isArray(rowsArr) ? rowsArr : []).map(r => {
			const entityId = parseInt(r.entity_id ?? r.entityId, 10);
			const cityEntityId = r.city_entity_id || r.cityentity_id || r.cityEntityId || '';
			const level = parseInt(r.level ?? r.current_level, 10) || 0;
			const maxLevel = parseInt(r.max_level ?? r.maxLevel, 10) || 0;
			const curProg = parseInt(r.current_progress ?? r.invested_forge_points ?? r.currentProgress, 10) || 0;
			const maxProg = parseInt(r.max_progress ?? r.forge_points_for_level_up ?? r.maxProgress, 10) || 0;
			const tierRaw = (r.currentTier && typeof r.currentTier === 'object')
				? r.currentTier.value
				: (r.currentTier || r.tier?.value || r.tier || r.prestige_tier || '');
			const rawRank = r.rank !== undefined && r.rank !== null ? parseInt(r.rank, 10) : NaN;
			const playerRank = (!Number.isNaN(rawRank) && rawRank > 0) ? rawRank : null;
			const canContribute = r.canContribute !== false && r.can_contribute !== false;
			const unlockedOk = !(maxLevel > 0 && level >= maxLevel && curProg === 0);

			return {
				entityId, cityEntityId, buildingName: resolveBuildingName(cityEntityId, r.name),
				level, maxLevel, currentProgress: curProg, maxProgress: maxProg, tierRaw, playerRank,
				isOpen: Boolean(canContribute && unlockedOk && maxProg > 0 && curProg < maxProg)
			};
		});

		return { playerId, rawRows: mapped };
	}

	function normalizeOverviewFromCityVisit(respData) {
		const op = respData?.other_player;
		if (op) recordPlayerObj(op, null, 'social');
		const playerId = parseInt(op?.player_id, 10);
		if (!playerId || Number.isNaN(playerId)) return null;

		const entities = Array.isArray(respData?.city_map?.entities) ? respData.city_map.entities : [];
		const gbEntities = entities.filter(x => x && x.type === 'greatbuilding');

		const mapped = gbEntities.map(x => {
			const entityId = parseInt(x.id ?? x.entity_id, 10);
			const cityEntityId = x.cityentity_id || x.city_entity_id || '';
			const level = parseInt(x.level, 10) || 0;
			const maxLevel = parseInt(x.max_level ?? x.maxLevel, 10) || 0;
			const curProg = parseInt(x.state?.invested_forge_points ?? x.state?.current_progress, 10) || 0;
			const fallbackMax = (typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[level]) || 0;
			const maxProg = parseInt(x.state?.forge_points_for_level_up ?? x.state?.max_progress, 10) || fallbackMax;
			const connected = x.connected !== undefined && x.connected !== 0 && x.connected !== false;
			const unlockedOk = !(maxLevel > 0 && level >= maxLevel && curProg === 0);

			return {
				entityId, cityEntityId, buildingName: resolveBuildingName(cityEntityId, x.name),
				level, maxLevel, currentProgress: curProg, maxProgress: maxProg, tierRaw: x.tier || '', playerRank: null,
				isOpen: Boolean(connected && unlockedOk && maxProg > 0 && curProg < maxProg)
			};
		});

		return { playerId, rawRows: mapped };
	}

	function openOrUpdateOverviewWindow() {
		if (!lastOverviewState || !lastOverviewState.rel?.allowed) return;
		injectStyles();
		if ($('#pmSnipeOverviewBox').length === 0) {
			FH.HTML.Box({
				id: 'pmSnipeOverviewBox', title: '\uD83C\uDFAF Kontrola VB \u2014 podhozy',
				auto_close: true, dragdrop: true, minimize: true, resize: true
			});
		}
		renderOverviewBoxContent(false);
	}

	function buildOverviewResultsHtml(evalData) {
		const multLabel = String(Math.round((1 + evalData.minPct / 100) * 1000) / 1000).replace('.', ',');
		const h = [];

		h.push(`<div class="pm-ov-stats"><span>Otev\u0159en\u00e9: <b>${evalData.openCount}</b> \u00b7 Tipy / ke kontrole: <b>${evalData.candidates.length}</b> \u00b7 Zm\u011bny: <b>${evalData.changedCount}</b> \u00b7 Beze zm\u011bny: <b>${evalData.unchangedIdleRows.length}</b></span></div>`);

		if (evalData.candidates.length === 0) {
			let emptyMsg;
			if (evalData.openCount === 0) emptyMsg = '\u017d\u00e1dn\u00e9 otev\u0159en\u00e9 Velkolep\u00e9 budovy k p\u0159\u00edhozu.';
			else if (evalData.unchangedIdleRows.length > 0 && evalData.changedCount === 0 && evalData.otherOpenRows.length === 0) {
				emptyMsg = '\u2705 Od posledn\u00ed kontroly \u017e\u00e1dn\u00e1 zm\u011bna \u2014 nemus\u00ed\u0161 nic otv\u00edrat.';
			} else {
				emptyMsg = `\u017d\u00e1dn\u00e1 budova te\u010f nespl\u0148uje limit zisku (\u2265 ${FH.HTML.Format(evalData.minFp)} BV a \u2265 ${multLabel}\u00d7).`;
			}
			h.push(`<div class="pm-ov-empty">${emptyMsg}</div>`);
		} else {
			for (const c of evalData.candidates) {
				const isVerified = c.checkState === 'VERIFIED_OPEN';
				const isChanged = c.checkState === 'CHANGED';
				const isWatchSelf = c.checkState === 'WATCH_SELF';

				let badgeTxt;
				if (isVerified) badgeTxt = `\u2705 Ov\u011b\u0159eno \u00b7 ${c.placesLabel}`;
				else if (isWatchSelf) {
					const dTxt = c.deltaFp !== 0 ? `${c.deltaFp > 0 ? '+' : ''}${FH.HTML.Format(c.deltaFp)} BV \u00b7 ` : '';
					badgeTxt = `\uD83D\uDCCD ${dTxt}Zkontroluj ${c.placesLabel}`;
				} else if (isChanged) {
					const dTxt = c.levelChanged ? 'Nov\u00e1 \u00far.' : `${c.deltaFp >= 0 ? '+' : ''}${FH.HTML.Format(c.deltaFp)} BV`;
					badgeTxt = `\uD83D\uDD04 ${dTxt} \u00b7 Mo\u017en\u00e9 ${c.placesLabel}`;
				} else {
					badgeTxt = `\uD83C\uDD95 Mo\u017en\u00e9 ${c.placesLabel}`;
				}

				const cardCls = 'pm-ov-card' + (isVerified ? ' verified' : (isWatchSelf ? ' watch' : ((isChanged || c.isMultiPlace) ? ' hot' : '')));
				const pillCls = 'pm-ov-pill' + (isVerified ? ' verified' : (isWatchSelf ? ' watch' : ''));
				const rightActionHtml = c.minLock > 0
					? `<div class="pm-ov-copy-btn" data-copy="${c.minLock}" title="Kliknut\u00edm zkop\u00edruje\u0161 \u010d\u00e1stku do schr\u00e1nky (${FH.HTML.Format(c.minLock)} BV)">${isVerified ? '\uD83D\uDD12' : '\u26A1'} ${FH.HTML.Format(c.minLock)}<span class="pm-ov-btn-sub pm-profit-pos">+${FH.HTML.Format(c.bestProfit)} BV</span></div>`
					: `<span class="pm-ov-pill watch">Otev\u0159i VB</span>`;

				h.push(`<div class="${cardCls}"><div class="pm-ov-card-head">` +
					`<span class="pm-ov-gb-name">${FH.HTML.escapeHtml(c.buildingName)} \u00b7 \u00far. ${c.level}\u2192${c.targetLevel}</span>` +
					`<span class="${pillCls}">${badgeTxt}</span></div>` +
					`<div class="pm-ov-prog">Pokrok: <b>${FH.HTML.Format(c.currentProgress)}</b> / ${FH.HTML.Format(c.maxProgress)} BV \u00b7 zb\u00fdv\u00e1 <b>${FH.HTML.Format(c.remainingFp)} BV</b></div>` +
					`<div class="pm-ov-card-body"><div class="pm-ov-spots">${c.spotLines.join('<br>')}</div>${rightActionHtml}</div></div>`);
			}
		}

		if (evalData.heldRows.length > 0) {
			h.push(`<div class="pm-ov-section-title">\uD83D\uDCCD Moje pozice u hr\u00e1\u010de (${evalData.heldRows.length}):</div>`);
			for (const hr of evalData.heldRows) {
				const profSign = hr.heldProfit >= 0 ? '+' : '';
				const profCls = hr.heldProfit >= 0 ? 'pm-profit-pos' : 'pm-profit-neg';
				const rowCls = hr.needsRecheck ? 'pm-ov-row held-warn' : 'pm-ov-row held';
				const plTxt = hr.heldPlace ? `P${hr.heldPlace}` : 'N\u00e1hoz';
				const fpTxt = hr.selfFp > 0 ? ` (${FH.HTML.Format(hr.selfFp)} BV)` : '';
				let secTxt = hr.isLocked ? '100% jist\u00e9' : 'nepoji\u0161t\u011bno';
				if (hr.needsRecheck) {
					const dStr = hr.deltaFp > 0 ? ` (+${FH.HTML.Format(hr.deltaFp)} BV v budov\u011b)` : '';
					secTxt = hr.rankDropped ? `\u26A0\uFE0F p\u0159echozeno${dStr} \u2014 zkontroluj!` : `nepoji\u0161t\u011bno${dStr} \u2014 zkontroluj`;
				}
				const rightCol = hr.selfFp > 0 ? `<b class="${profCls}">${profSign}${FH.HTML.Format(hr.heldProfit)} BV</b>` : `<span style="color:#7dd3fc;font-weight:700;">Otev\u0159i VB</span>`;
				h.push(`<div class="${rowCls}"><div><b>${hr.isLocked ? '\u2705' : (hr.needsRecheck ? '\uD83D\uDD04' : '\uD83D\uDCCD')} ${FH.HTML.escapeHtml(hr.buildingName)}</b> (${hr.level}\u2192${hr.targetLevel})<br><small>${plTxt}${fpTxt} \u00b7 ${secTxt}</small></div>${rightCol}</div>`);
			}
		}

		if (evalData.unchangedIdleRows.length > 0) {
			h.push(`<button type="button" class="pm-ov-collapse" data-toggle="unchanged">${showUnchangedIdle ? '\u25BC' : '\u25B6'} \u2713 Zkontrolov\u00e1no beze zm\u011bny \u2014 net\u0159eba otv\u00edrat (${evalData.unchangedIdleRows.length})</button>`);
			if (showUnchangedIdle) {
				for (const u of evalData.unchangedIdleRows) {
					h.push(`<div class="pm-ov-row" style="opacity:0.8;"><span><b>${FH.HTML.escapeHtml(u.buildingName)}</b> (${u.level}\u2192${u.targetLevel})</span><span>${FH.HTML.Format(u.currentProgress)} / ${FH.HTML.Format(u.maxProgress)} BV</span></div>`);
				}
			}
		}

		if (evalData.otherOpenRows.length > 0) {
			h.push(`<button type="button" class="pm-ov-collapse" data-toggle="otheropen">${showOutOfRangeOpen ? '\u25BC' : '\u25B6'} Ostatn\u00ed otev\u0159en\u00e9 budovy pod limitem (${evalData.otherOpenRows.length})</button>`);
			if (showOutOfRangeOpen) {
				for (const o of evalData.otherOpenRows) {
					const missTxt = o.missingForP1 !== null ? `do limitu P1 chyb\u00ed +${FH.HTML.Format(o.missingForP1)} BV` : 'mimo dosah';
					h.push(`<div class="pm-ov-row"><div><b>${FH.HTML.escapeHtml(o.buildingName)}</b> (${o.level}\u2192${o.targetLevel})<br><small>${FH.HTML.Format(o.currentProgress)} / ${FH.HTML.Format(o.maxProgress)} BV</small></div><span style="color:#fcd34d;font-weight:700;">${missTxt}</span></div>`);
				}
			}
		}
		return h.join('');
	}

	function renderOverviewBoxContent(resultsOnly) {
		let $body = $('#pmSnipeOverviewBoxBody');
		if ($body.length === 0) $body = $('#pmSnipeOverviewBox');
		if ($body.length === 0 || !lastOverviewState) return;

		const { rel, evalData } = lastOverviewState;
		if (!rel?.allowed || !evalData) return;

		const multLabel = String(Math.round((1 + evalData.minPct / 100) * 1000) / 1000).replace('.', ',');
		if (resultsOnly && $body.find('#pm-ov-results-wrap').length > 0) {
			$body.find('#pm-ov-mult-lbl').html(`(${multLabel}&times;)`);
			$body.find('#pm-ov-results-wrap').html(buildOverviewResultsHtml(evalData));
			return;
		}

		const copperStr = String(Math.round(evalData.copperBoostPct * 10) / 10).replace('.', ',');
		const goldStr = String(Math.round(evalData.goldBoostPct * 10) / 10).replace('.', ',');
		const clanTxt = rel.clanName ? `\uD83D\uDEE1\uFE0F ${FH.HTML.escapeHtml(rel.clanName)}` : 'Bez cechu';
		const sndOn = isSnipeSoundEnabled();
		const sndBtnHtml = `<button type="button" class="pm-ov-sound-btn${sndOn ? '' : ' off'}" title="Zapnout / vypnout zvukov\u00e9 cinknut\u00ed p\u0159i n\u00e1lezu podhozu">${sndOn ? '\uD83D\uDD14 Zvuk' : '\uD83D\uDD15 Zvuk'}</button>`;

		const h = [];
		h.push(`<div class="pm-ov-banner"><div><span class="pm-ov-player-name">${FH.HTML.escapeHtml(rel.playerName)}</span><span class="pm-rel-badge">${rel.relationLabel}</span><div class="pm-ov-clan">${clanTxt}</div></div>` +
			`<div style="text-align:right;font-size:12.5px;color:#e2e8f0;"><div>M\u011b\u010f: <b>${copperStr}%</b> \u00b7 Zlato: <b>${goldStr}%</b></div>${sndBtnHtml}</div></div>`);

		h.push(`<div class="pm-ov-filter-bar"><span>Filtr tip\u016f: min.</span><div>` +
			`<input type="number" id="pm-ov-min-fp" class="pm-ov-input" min="0" step="5" value="${evalData.minFp}" title="Minim\u00e1ln\u00ed \u010dist\u00fd zisk v BV"> <span>BV a</span> ` +
			`<input type="number" id="pm-ov-min-pct" class="pm-ov-input" min="0" step="0.5" value="${evalData.minPct}" title="Minim\u00e1ln\u00ed zhodnocen\u00ed vkladu v %"> ` +
			`<span>% <small id="pm-ov-mult-lbl" style="opacity:0.85;">(${multLabel}&times;)</small></span></div></div>`);

		h.push(`<div id="pm-ov-results-wrap">${buildOverviewResultsHtml(evalData)}</div>`);
		$body.html(h.join(''));
	}

	function handleIncomingOverview(normObj, sourceType) {
		if (!normObj || !normObj.playerId) return;
		const rel = evaluateOwnerRelation(normObj.playerId);

		if (!rel.allowed) {
			if (rel.reason === 'self' || rel.reason === 'guild' || rel.reason === 'guild_cached') closeOverviewWindowIfOpen();
			return;
		}

		const isNewPlayer = !lastOverviewState || lastOverviewState.playerId !== normObj.playerId;
		if (isNewPlayer) {
			showUnchangedIdle = false;
			showOutOfRangeOpen = false;
		}

		const evalData = evaluateOverviewRows(normObj.playerId, normObj.rawRows);
		lastOverviewState = { playerId: normObj.playerId, rel, rawRows: normObj.rawRows, evalData };

		if (evalData.alertKeys.length > 0) {
			const hasNewAlert = (lastChimedPlayerId !== normObj.playerId) || evalData.alertKeys.some(k => !lastChimedKeys.has(k));
			if (hasNewAlert) {
				lastChimedPlayerId = normObj.playerId;
				lastChimedKeys = new Set(evalData.alertKeys);
				playSnipeChime(false);
			}
		} else if (lastChimedPlayerId === normObj.playerId) {
			lastChimedKeys = new Set();
		}

		if ($('#OwnPartBox').length > 0) renderIntoOwnPartBox();

		if (sourceType === 'overview') {
			openOrUpdateOverviewWindow();
		} else if (sourceType === 'visit') {
			if ($('#pmSnipeOverviewBox').length > 0 || evalData.candidates.length > 0) openOrUpdateOverviewWindow();
		}
	}
