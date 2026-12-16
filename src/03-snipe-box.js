// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function saveSnapshotFromSnipeResult(ownerId, entityId, cityEntityId, curLevel, investedSum, totalFP, snipeData) {
		if (!ownerId || !entityId || !snipeData || snipeData.lockedLevel) return;
		ensureInspectedLoaded();

		const lockableProfitRows = snipeData.rows
			.filter(r => r.state === 'LOCKABLE' && r.netProfit > 0)
			.map(r => ({ place: r.place, topUp: r.topUp, safeTotal: r.safeTotal, netProfit: r.netProfit }));

		let heldProfit = 0;
		if (snipeData.selfContribution > 0 && snipeData.selfCurrentPlace !== null) {
			const myRow = snipeData.rows.find(r => r.place === snipeData.selfCurrentPlace);
			const gross = myRow ? myRow.grossReward : 0;
			heldProfit = gross - snipeData.selfContribution;
		}

		const key = `${ownerId}_${entityId}`;
		inspectedGbs[key] = {
			cityEntityId: cityEntityId || '',
			level: curLevel,
			isGold: snipeData.tier === 'gold',
			slotsCount: snipeData.slotsCount || (snipeData.tier === 'gold' ? 7 : 5),
			invested: investedSum,
			total: totalFP,
			selfFp: snipeData.selfContribution,
			selfPlace: snipeData.selfCurrentPlace,
			lockedPlace: snipeData.alreadyLockedPlace,
			heldProfit,
			compFps: Array.isArray(snipeData.competitorFps) ? snipeData.competitorFps.slice(0, 7) : [],
			snipes: lockableProfitRows,
			ts: Date.now()
		};
		saveInspectedGbs();

		if (snipeData.selfContribution > 0) {
			knownSelfContribs[key] = {
				ownerId,
				entityId: parseInt(entityId, 10) || 0,
				cityEntityId: cityEntityId || '',
				buildingName: resolveBuildingName(cityEntityId, ''),
				playerName: snipeData.rel?.playerName || '',
				level: curLevel,
				selfFp: snipeData.selfContribution,
				selfPlace: snipeData.selfCurrentPlace,
				seenProgress: investedSum,
				ts: Date.now()
			};
			saveKnownSelfContribs();
		} else if (knownSelfContribs[key] && knownSelfContribs[key].level <= curLevel) {
			delete knownSelfContribs[key];
			saveKnownSelfContribs();
		}
	}

	function computeSnipeDataForGb(entity, rankings, tierHint, shouldSaveSnapshot, isCurrentOpenGb) {
		if (!entity || !Array.isArray(rankings)) return null;

		const ownerId = parseInt(entity.player_id, 10);
		const rel = evaluateOwnerRelation(ownerId);
		if (!rel.allowed || rel.isFavorite) return null;

		const curLevel = parseInt(entity.level, 10) || 0;
		const maxLevel = parseInt(entity.max_level, 10) || 0;
		const effTierHint = tierHint || entity.tier || '';
		const isGold = isGoldTierForLevel(entity.cityentity_id, curLevel, effTierHint, Boolean(isCurrentOpenGb), rankings);
		const tier = isGold ? 'gold' : 'copper';
		const slotsCount = getSlotsCountForGb(entity.cityentity_id, curLevel, isGold, Boolean(isCurrentOpenGb), rankings);
		const myBoostPct = getMyBoostPct(tier);
		const { minFp, minPct } = getMinProfitSettings();

		if (maxLevel > 0 && curLevel >= maxLevel) {
			return { lockedLevel: true, ownerId, entityId: entity.id, rel, tier, slotsCount, myBoostPct, minFp, minPct };
		}

		const totalFP = parseInt(entity.state?.forge_points_for_level_up, 10) || 0;
		if (totalFP <= 0) return null;

		const myArcMult = 1 + (myBoostPct / 100);
		const roundFn = (FH.Main && typeof FH.Main.round === 'function') ? FH.Main.round : Math.round;

		let investedSum = 0;
		let selfContribution = 0;
		let selfOrderPos = Infinity;
		const competitors = [];
		const baseRewardsByPlace = {};

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (!entry) continue;
			if (entry.player) recordPlayerObj(entry.player, null, 'ranking');

			const fp = parseInt(entry.forge_points, 10) || 0;
			investedSum += fp;

			const rankNum = (entry.rank !== undefined && entry.rank !== null) ? parseInt(entry.rank, 10) : null;
			if (rankNum !== null && rankNum >= 1 && rankNum <= slotsCount && entry.reward) {
				const spAmt = parseInt(entry.reward.strategy_point_amount, 10);
				baseRewardsByPlace[rankNum] = Number.isNaN(spAmt) ? 0 : roundFn(spAmt);
			}

			const pid = entry.player?.player_id !== undefined ? parseInt(entry.player.player_id, 10) : null;
			const isSelfEntry = Boolean(entry.player?.is_self || (pid !== null && pid === FH.Player?.ID));
			const isOwnerEntry = (pid !== null && pid === ownerId);
			const isDeletedEntry = (rankNum === null || rankNum < 0) && !isOwnerEntry && !isSelfEntry;
			if (isOwnerEntry || isDeletedEntry) continue;

			if (isSelfEntry) {
				selfContribution += fp;
				if (fp > 0 && idx < selfOrderPos) selfOrderPos = idx;
				continue;
			}
			if (fp > 0) competitors.push({ fp, orderPos: idx, playerId: pid });
		}

		const recheckRel = evaluateOwnerRelation(ownerId);
		if (!recheckRel.allowed || recheckRel.isFavorite) return null;

		const fallbackRewards = getBaseRewardsForLevel(entity.cityentity_id, curLevel, totalFP, isGold, slotsCount);
		for (let p = 1; p <= slotsCount; p++) {
			if (baseRewardsByPlace[p] === undefined) baseRewardsByPlace[p] = fallbackRewards[p - 1] || 0;
		}

		competitors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		const competitorFps = competitors.map(c => c.fp);

		const actualRemaining = Math.max(0, totalFP - investedSum);
		const remainingWithoutSelf = actualRemaining + selfContribution;

		function needToBeatUs(comp, X) {
			const cFp = comp ? comp.fp : 0;
			if (cFp > X) return 0;
			if (cFp === X) {
				if (X <= 0) return 0;
				if (X === selfContribution && selfContribution > 0) {
					return (selfOrderPos < (comp ? comp.orderPos : Infinity)) ? 1 : 0;
				}
				return 0;
			}
			return (X + 1) - cFp;
		}

		function sumCompetitorsNeed(k, X) {
			let sum = 0;
			for (let j = 0; j < k; j++) {
				const n = needToBeatUs(competitors[j], X);
				if (j === k - 1 && n === 0) return 0;
				sum += n;
			}
			return sum;
		}

		function isPlaceLockedAt(k, X) {
			if (X < 1 || X > remainingWithoutSelf) return false;
			const sumNeed = sumCompetitorsNeed(k, X);
			return sumNeed > 0 && (remainingWithoutSelf - X) < sumNeed;
		}

		let alreadyLockedPlace = null;
		let selfCurrentPlace = null;
		if (selfContribution > 0) {
			let aheadNow = 0;
			for (const c of competitors) {
				if (needToBeatUs(c, selfContribution) === 0) aheadNow++;
			}
			selfCurrentPlace = aheadNow + 1;
			for (let k = 1; k <= slotsCount; k++) {
				if (isPlaceLockedAt(k, selfContribution)) { alreadyLockedPlace = k; break; }
			}
		}

		const rows = [];
		let prevSafeTotal = null;
		let bestWaitHint = null;

		for (let k = 1; k <= slotsCount; k++) {
			const baseFp = baseRewardsByPlace[k] || 0;
			const grossReward = baseFp > 0 ? roundFn(baseFp * myArcMult) : 0;

			if (alreadyLockedPlace !== null && k === alreadyLockedPlace) {
				rows.push({
					place: k, state: 'HELD_LOCKED', baseFp, grossReward, safeTotal: selfContribution,
					topUp: 0, netProfit: grossReward - selfContribution, meetsLimit: true, isSelfSpot: true
				});
				prevSafeTotal = selfContribution;
				continue;
			}
			if (alreadyLockedPlace !== null && k > alreadyLockedPlace) {
				rows.push({ place: k, state: 'BETTER_LOCKED', baseFp, grossReward, alreadyLockedPlace });
				continue;
			}
			if (actualRemaining <= 0 || !isPlaceLockedAt(k, remainingWithoutSelf)) {
				rows.push({ place: k, state: 'IMPOSSIBLE', baseFp, grossReward });
				continue;
			}

			let lo = Math.max(1, selfContribution);
			let hi = remainingWithoutSelf;
			while (lo < hi) {
				const mid = Math.floor((lo + hi) / 2);
				if (isPlaceLockedAt(k, mid)) hi = mid;
				else lo = mid + 1;
			}

			const safeTotal = lo;
			if (prevSafeTotal !== null && safeTotal === prevSafeTotal) {
				rows.push({ place: k, state: 'SAME_AS_HIGHER', baseFp, grossReward });
				continue;
			}
			prevSafeTotal = safeTotal;

			const topUp = Math.max(0, safeTotal - selfContribution);
			const netProfit = grossReward - safeTotal;
			const meetsLimit = meetsOverviewThreshold(safeTotal, netProfit, minFp, minPct);
			const levelsGb = (safeTotal === remainingWithoutSelf);
			const isSelfSpot = (selfCurrentPlace === k);

			if (!meetsLimit && grossReward >= 2) {
				const targetX = computeMaxTargetForLimit(grossReward, minFp, minPct);
				if (targetX >= Math.max(1, selfContribution)) {
					const sNeed = sumCompetitorsNeed(k, targetX);
					if (sNeed > 0) {
						const maxAllowedRem = targetX + sNeed - 1;
						const missingFp = remainingWithoutSelf - maxAllowedRem;
						if (missingFp > 0 && (!bestWaitHint || missingFp < bestWaitHint.missingFp)) {
							bestWaitHint = { place: k, missingFp };
						}
					}
				}
			}

			rows.push({
				place: k, state: 'LOCKABLE', baseFp, grossReward, safeTotal, topUp,
				netProfit, meetsLimit, levelsGb, isSelfSpot
			});
		}

		const resultObj = {
			lockedLevel: false, ownerId, entityId: entity.id, rel: recheckRel, tier, slotsCount, myBoostPct,
			minFp, minPct, actualRemaining, selfContribution, selfCurrentPlace, alreadyLockedPlace,
			competitorFps, bestWaitHint, rows
		};

		if (shouldSaveSnapshot) {
			saveSnapshotFromSnipeResult(ownerId, entity.id, entity.cityentity_id, curLevel, investedSum, totalFP, resultObj);
			if (lastOverviewState && lastOverviewState.playerId === ownerId) {
				for (const item of lastOverviewState.rawRows) {
					if (item.entityId === parseInt(entity.id, 10)) {
						item.currentProgress = investedSum;
						item.maxProgress = totalFP;
						item.level = curLevel;
						item.playerRank = selfCurrentPlace;
						item.tierRaw = tier;
					}
				}
				lastOverviewState.evalData = evaluateOverviewRows(ownerId, lastOverviewState.rawRows);
				if ($('#pmSnipeOverviewBox').length > 0) renderOverviewBoxContent(false);
			}
		}

		return resultObj;
	}

	function computeSnipeData(shouldSaveSnapshot) {
		const gb = FH.Main?.CurrentGB;
		if (!gb || gb.isPreviousLevel || Parts?.IsPreviousLevel || Parts?.IsNextLevel) return null;
		return computeSnipeDataForGb(gb.Entity, gb.Rankings, gb.Tier || gb.Entity?.tier, shouldSaveSnapshot, true);
	}

	function tryDirectGbSnapshotFromNetwork(ownerId, entityId, reqArgs, respData, rankings) {
		ensureInspectedLoaded();
		const rel = evaluateOwnerRelation(ownerId);
		if (!rel.allowed || rel.isFavorite) return;

		let ent = (respData && typeof respData === 'object' && !Array.isArray(respData) && respData.entity) ? respData.entity : null;
		let tierHint = respData?.tier || ent?.tier || '';
		let isCurMatch = false;

		const curGb = FH.Main?.CurrentGB;
		if (curGb?.Entity && parseInt(curGb.Entity.id, 10) === entityId && parseInt(curGb.Entity.player_id, 10) === ownerId) {
			if (!curGb.isPreviousLevel && !Parts?.IsPreviousLevel && !Parts?.IsNextLevel) {
				if (!ent) ent = curGb.Entity;
				tierHint = tierHint || curGb.Tier || curGb.Entity?.tier || '';
				isCurMatch = true;
			}
		}

		if (!ent) {
			const ovRow = (lastOverviewState && lastOverviewState.playerId === ownerId)
				? lastOverviewState.rawRows.find(x => x.entityId === entityId)
				: null;
			const snap = inspectedGbs[`${ownerId}_${entityId}`] || null;
			const reqLevel = reqArgs && reqArgs.length >= 3 ? parseInt(reqArgs[2], 10) : NaN;
			const cityEntityId = ovRow?.cityEntityId || snap?.cityEntityId || '';
			const level = !Number.isNaN(reqLevel) ? reqLevel : (ovRow ? ovRow.level : (snap ? snap.level : -1));
			let totalFp = 0;
			if (ovRow && ovRow.level === level && ovRow.maxProgress > 0) totalFp = ovRow.maxProgress;
			else if (snap && snap.level === level && snap.total > 0) totalFp = snap.total;
			else if (cityEntityId && level >= 0 && typeof GreatBuildings !== 'undefined') {
				totalFp = parseInt(GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[level], 10) || 0;
			}
			if (cityEntityId && level >= 0 && totalFp > 0) {
				tierHint = tierHint || ovRow?.tierRaw || (snap?.isGold ? 'gold' : '');
				ent = {
					id: entityId, player_id: ownerId, cityentity_id: cityEntityId,
					level, max_level: ovRow?.maxLevel || 0, state: { forge_points_for_level_up: totalFp }
				};
			}
		}

		if (ent) computeSnipeDataForGb(ent, rankings, tierHint, true, isCurMatch);
	}

	function formatSignedFp(val) {
		const formatted = FH.HTML.Format(val);
		return val > 0 ? ('+' + formatted) : formatted;
	}

	function buildSnipeBoxHtml(snipe) {
		ensureInspectedLoaded();
		const showAll = FH.Storage.getItem(STORAGE_SHOW_ALL_KEY) === 'true';
		const boostFormatted = String(Math.round(snipe.myBoostPct * 10) / 10).replace('.', ',');
		const multLim = String(Math.round((1 + (snipe.minPct || 0) / 100) * 1000) / 1000).replace('.', ',');
		const tierIcon = snipe.tier === 'gold' ? '\uD83D\uDFE1 Zlato' : '\uD83D\uDFE4 M\u011b\u010f';

		let radarBarHtml = '';
		if (closedGbAlerts.length > 0) {
			const topAlert = closedGbAlerts[0];
			const moreCnt = closedGbAlerts.length > 1 ? ` (+${closedGbAlerts.length - 1})` : '';
			const lvTxt = topAlert.nextLevel > 0 ? ` (\u00far. ${topAlert.nextLevel})` : '';
			radarBarHtml = `<div class="pm-radar-bar" title="Kliknut\u00edm otev\u0159e\u0161 Radar zav\u0159en\u00fdch VB ke kontrole">` +
				`<span>\uD83D\uDD14 Zav\u0159en\u00e1 VB: <b>${FH.HTML.escapeHtml(topAlert.playerName)}</b> \u2014 ${FH.HTML.escapeHtml(topAlert.buildingName)}${lvTxt}${moreCnt}</span>` +
				`<u>Radar</u></div>`;
		}

		let otherTipsHtml = '';
		if (lastOverviewState && lastOverviewState.playerId === snipe.ownerId && lastOverviewState.evalData) {
			const otherCands = lastOverviewState.evalData.candidates.filter(c => c.entityId !== parseInt(snipe.entityId, 10));
			if (otherCands.length > 0) {
				const shortList = otherCands.slice(0, 3)
					.map(c => `${FH.HTML.escapeHtml(c.buildingName)} (${c.placesLabel}${c.minLock ? ' od ' + FH.HTML.Format(c.minLock) : ''})`)
					.join(' \u00b7 ');
				otherTipsHtml = `<div class="pm-other-tips-bar" title="Kliknut\u00edm otev\u0159e\u0161 okno Kontrola VB se v\u0161emi tipy u tohoto hr\u00e1\u010de">` +
					`\uD83C\uDFAF Dal\u0161\u00ed tipy u hr\u00e1\u010de (${otherCands.length}): ${shortList} \u2014 <u>Zobrazit p\u0159ehled</u></div>`;
			}
		}

		if (snipe.lockedLevel) {
			return `<div id="pm-snipe-box">${radarBarHtml}${otherTipsHtml}<div class="pm-snipe-head">` +
				`<span><span class="pm-snipe-title">\uD83C\uDFAF Podhozy</span> <span class="pm-rel-badge">${snipe.rel.relationLabel}</span></span>` +
				`<span style="font-size:13px;font-weight:700;">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}

		const visibleRows = showAll
			? snipe.rows
			: snipe.rows.filter(r => r.state === 'HELD_LOCKED' || (r.state === 'LOCKABLE' && (r.meetsLimit || r.isSelfSpot)));

		const toggleLabel = showAll ? `Nad limit (\u2265${snipe.minFp})` : `V\u0161e (${snipe.rows.length})`;
		const out = [];

		out.push(`<div id="pm-snipe-box">${radarBarHtml}${otherTipsHtml}<div class="pm-snipe-head"><span>` +
			`<span class="pm-snipe-title">\uD83C\uDFAF Podhozy</span>` +
			`<span class="pm-rel-badge">${snipe.rel.relationLabel}</span>` +
			`<span class="pm-snipe-bonus">(${tierIcon} <b>${boostFormatted}%</b> \u00b7 \u2265${FH.HTML.Format(snipe.minFp)} BV / ${multLim}&times;)</span>` +
			`</span><button type="button" class="btn btn-slim pm-snipe-toggle-all">${toggleLabel}</button></div>`);

		if (visibleRows.length === 0) {
			const anyLockable = snipe.rows.some(r => r.state === 'LOCKABLE');
			const maxSmallProfit = snipe.rows
				.filter(r => r.state === 'LOCKABLE' && r.netProfit > 0)
				.reduce((mx, r) => Math.max(mx, r.netProfit), 0);
			let msg = 'V\u0161echny pozice jsou u\u017e obsazen\u00e9 nebo zamknut\u00e9.';
			if (anyLockable) {
				msg = maxSmallProfit > 0
					? `\u017d\u00e1dn\u00fd podhoz nad limit \u2265 ${FH.HTML.Format(snipe.minFp)} BV / ${multLim}\u00d7 (max. +${FH.HTML.Format(maxSmallProfit)} BV)`
					: '\u017d\u00e1dn\u00fd ziskov\u00fd podhoz';
				if (snipe.bestWaitHint) {
					msg += ` \u00b7 do limitu <b>P${snipe.bestWaitHint.place}</b> chyb\u00ed <b>+${FH.HTML.Format(snipe.bestWaitHint.missingFp)} BV</b>`;
				}
			}
			if (snipe.selfContribution === 0 && snipe.actualRemaining >= 2) {
				msg += ` <strong class="pm-spy-btn copy-fp clickable" data-copy="1" title="Vlo\u017e\u00ed 1 BV jako zvone\u010dek \u2014 a\u017e soused budovu zav\u0159e, Radar t\u011b hned upozorn\u00ed na novou \u00farove\u0148">\uD83D\uDC41\uFE0F \u0160pion (1 BV)</strong>`;
			}
			out.push(`<div class="pm-snipe-empty">${msg}</div></div>`);
			return out.join('');
		}

		out.push(`<table class="foe-table pm-snipe-table"><thead><tr>` +
			`<th>#</th><th class="text-center">Z\u00e1mek (100%)</th><th class="text-center">N\u00e1vrat</th><th class="text-center">\u010cist\u00fd zisk</th>` +
			`</tr></thead><tbody>`);

		for (const row of visibleRows) {
			if (row.state === 'HELD_LOCKED') {
				const profCls = row.netProfit >= 0 ? 'pm-profit-pos' : 'pm-profit-neg';
				out.push(`<tr class="bg-blue"><td class="pm-place-cell">P${row.place}</td>` +
					`<td class="text-center"><b>\u2705 Dr\u017e\u00ed\u0161 (${FH.HTML.Format(row.safeTotal)})</b></td>` +
					`<td class="text-center">${FH.HTML.Format(row.grossReward)}</td>` +
					`<td class="text-center"><span class="pm-profit-val ${profCls}">${formatSignedFp(row.netProfit)}</span></td></tr>`);
				continue;
			}
			if (row.state === 'BETTER_LOCKED') {
				out.push(`<tr class="text-grey"><td class="pm-place-cell">P${row.place}</td>` +
					`<td class="text-center"><small>dr\u017e\u00ed\u0161 P${row.alreadyLockedPlace}</small></td>` +
					`<td class="text-center">${FH.HTML.Format(row.grossReward)}</td><td class="text-center">-</td></tr>`);
				continue;
			}
			if (row.state === 'IMPOSSIBLE' || row.state === 'SAME_AS_HIGHER') {
				out.push(`<tr class="text-grey"><td class="pm-place-cell">P${row.place}</td>` +
					`<td class="text-center">-</td><td class="text-center">${FH.HTML.Format(row.grossReward)}</td><td class="text-center">-</td></tr>`);
				continue;
			}

			const profCls = row.meetsLimit ? 'pm-profit-pos' : (row.netProfit > 0 ? 'pm-profit-low' : (row.netProfit < 0 ? 'pm-profit-neg' : ''));
			const rowBg = row.isSelfSpot ? 'bg-blue' : (row.meetsLimit ? 'bg-green' : '');
			const warnIcon = row.levelsGb ? ' \u26A0\uFE0F' : '';
			const warnTitle = row.levelsGb ? 'Pozor: tento vklad rovnou dokon\u010d\u00ed \u00farove\u0148 budovy! ' : '';
			const lowNote = (!row.meetsLimit && row.netProfit > 0) ? ' <small style="opacity:0.85;">(pod limitem)</small>' : '';
			const depositLabel = snipe.selfContribution > 0
				? `+${FH.HTML.Format(row.topUp)} <small style="font-size:12.5px;font-weight:600;">(=${FH.HTML.Format(row.safeTotal)})</small>${warnIcon}`
				: `${FH.HTML.Format(row.topUp)}${warnIcon}`;

			out.push(`<tr class="${rowBg}"><td class="pm-place-cell">${row.isSelfSpot ? '\uD83D\uDCCD ' : ''}P${row.place}</td>` +
				`<td class="text-center"><strong class="pm-snipe-copy copy-fp clickable" data-copy="${row.topUp}" title="${warnTitle}Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00fd doplatek (${FH.HTML.Format(row.topUp)} BV)">${depositLabel}</strong></td>` +
				`<td class="text-center" style="font-weight:600;">${FH.HTML.Format(row.grossReward)}</td>` +
				`<td class="text-center"><span class="pm-profit-val ${profCls}">${formatSignedFp(row.netProfit)}</span>${lowNote}</td></tr>`);
		}

		out.push(`</tbody></table></div>`);
		return out.join('');
	}
