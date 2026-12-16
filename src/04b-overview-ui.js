// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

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
			const tierRaw = (x.currentTier && typeof x.currentTier === 'object') ? x.currentTier.value : (x.tier || '');

			return {
				entityId, cityEntityId, buildingName: resolveBuildingName(cityEntityId, x.name),
				level, maxLevel, currentProgress: curProg, maxProgress: maxProg, tierRaw, playerRank: null,
				isOpen: Boolean(connected && unlockedOk && maxProg > 0 && curProg < maxProg)
			};
		});

		return { playerId, rawRows: mapped };
	}

	function buildRadarSectionHtml() {
		ensureInspectedLoaded();
		if (closedGbAlerts.length === 0) return '';
		const rows = closedGbAlerts.slice(0, 12).map(a => {
			const lvTxt = a.nextLevel > 0 ? ` \u00b7 nov\u00e1 \u00far. <b>${a.nextLevel}\u2192${a.nextLevel + 1}</b>` : '';
			return `<div class="pm-radar-item"><span><b>${FH.HTML.escapeHtml(a.playerName)}</b> \u2014 ${FH.HTML.escapeHtml(a.buildingName)}${lvTxt} <small style="opacity:0.8;">(${formatRadarAge(a.ts)})</small></span>` +
				`<button type="button" class="pm-radar-dismiss" data-radar-key="${FH.HTML.escapeHtml(a.key)}" title="Skr\u00fdt upozorn\u011bn\u00ed">\u2715</button></div>`;
		}).join('');
		return `<div class="pm-radar-box"><div class="pm-radar-head"><span>\uD83D\uDD14 Zav\u0159en\u00e9 VB ke kontrole (${closedGbAlerts.length})</span>` +
			`<button type="button" class="pm-radar-clear-all">Vymazat v\u0161e</button></div>${rows}</div>`;
	}

	function openOrUpdateOverviewWindow(forceForRadar) {
		ensureInspectedLoaded();
		const hasValidPlayer = Boolean(lastOverviewState && lastOverviewState.rel?.allowed);
		if (!hasValidPlayer && !(forceForRadar && closedGbAlerts.length > 0)) return;
		injectStyles();
		if ($('#pmSnipeOverviewBox').length === 0) {
			FH.HTML.Box({
				id: 'pmSnipeOverviewBox', title: '\uD83C\uDFAF Kontrola VB \u2014 podhozy & Radar',
				auto_close: true, dragdrop: true, minimize: true, resize: true
			});
		}
		renderOverviewBoxContent(false);
	}

	function buildOverviewResultsHtml(evalData) {
		const isAlly = Boolean(evalData.isFavoriteAlly);
		const multLabel = String(Math.round((1 + evalData.minPct / 100) * 1000) / 1000).replace('.', ',');
		const h = [];

		h.push(`<div class="pm-ov-stats"><span>Otev\u0159en\u00e9: <b>${evalData.openCount}</b> \u00b7 ${isAlly ? 'Ji\u0161t\u011bn\u00fd pln\u00fd n\u00e1hoz' : 'Tipy / ke kontrole'}: <b>${evalData.candidates.length}</b>${isAlly ? '' : ` \u00b7 Zm\u011bny: <b>${evalData.changedCount}</b> \u00b7 Beze zm\u011bny: <b>${evalData.unchangedIdleRows.length}</b>`}</span></div>`);

		if (evalData.candidates.length === 0) {
			let emptyMsg;
			if (evalData.openCount === 0) emptyMsg = '\u017d\u00e1dn\u00e9 otev\u0159en\u00e9 Velkolep\u00e9 budovy k p\u0159\u00edhozu.';
			else if (isAlly) emptyMsg = '\u2B50 Hr\u00e1\u010d m\u00e1 aktivn\u00ed hv\u011bzdi\u010dku (chr\u00e1n\u011bn p\u0159ed podhozy) \u2014 zat\u00edm \u017e\u00e1dn\u00e1 pozice nen\u00ed poji\u0161t\u011bn\u00e1 na pln\u00fd n\u00e1hoz.';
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
				const goldTag = c.isGold ? `<span class="pm-ov-tier-tag">Zlato</span>` : '';

				let badgeTxt;
				if (c.isAllyFull) badgeTxt = `\u2B50 Pln\u00fd n\u00e1hoz \u00b7 ${c.placesLabel}`;
				else if (isVerified) badgeTxt = `\u2705 Ov\u011b\u0159eno \u00b7 ${c.placesLabel}`;
				else if (isWatchSelf) {
					const dTxt = c.deltaFp !== 0 ? `${c.deltaFp > 0 ? '+' : ''}${FH.HTML.Format(c.deltaFp)} BV \u00b7 ` : '';
					badgeTxt = `\uD83D\uDCCD ${dTxt}Zkontroluj ${c.placesLabel}`;
				} else if (isChanged) {
					const dTxt = c.levelChanged ? 'Nov\u00e1 \u00far.' : `${c.deltaFp >= 0 ? '+' : ''}${FH.HTML.Format(c.deltaFp)} BV`;
					badgeTxt = `\uD83D\uDD04 ${dTxt} \u00b7 Mo\u017en\u00e9 ${c.placesLabel}`;
				} else {
					badgeTxt = `\uD83C\uDD95 Mo\u017en\u00e9 ${c.placesLabel}`;
				}

				const cardCls = 'pm-ov-card' + ((isVerified || c.isAllyFull) ? ' verified' : (isWatchSelf ? ' watch' : ((isChanged || c.isMultiPlace) ? ' hot' : '')));
				const pillCls = 'pm-ov-pill' + ((isVerified || c.isAllyFull) ? ' verified' : (isWatchSelf ? ' watch' : ''));
				const subHtml = c.isAllyFull
					? `<span class="pm-ov-btn-sub" style="color:#fde68a;">pln\u00fd bonus</span>`
					: `<span class="pm-ov-btn-sub pm-profit-pos">+${FH.HTML.Format(c.bestProfit)} BV</span>`;
				const rightActionHtml = c.minLock > 0
					? `<div class="pm-ov-copy-btn" data-copy="${c.minLock}" title="Kliknut\u00edm zkop\u00edruje\u0161 \u010d\u00e1stku do schr\u00e1nky (${FH.HTML.Format(c.minLock)} BV)">${(isVerified || c.isAllyFull) ? '\uD83D\uDD12' : '\u26A1'} ${FH.HTML.Format(c.minLock)}${subHtml}</div>`
					: `<span class="pm-ov-pill watch">Otev\u0159i VB</span>`;

				h.push(`<div class="${cardCls}"><div class="pm-ov-card-head">` +
					`<span class="pm-ov-gb-name">${FH.HTML.escapeHtml(c.buildingName)}${goldTag} \u00b7 \u00far. ${c.level}\u2192${c.targetLevel}</span>` +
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
				let secTxt = hr.isLocked ? '100% jist\u00e9' : 'aktivn\u00ed vklad';
				if (hr.needsRecheck) {
					const dStr = hr.deltaFp > 0 ? ` (+${FH.HTML.Format(hr.deltaFp)} BV v budov\u011b)` : '';
					secTxt = hr.rankDropped ? `\u26A0\uFE0F p\u0159ehozeno${dStr} \u2014 zkontroluj!` : `nepoji\u0161t\u011bno${dStr} \u2014 zkontroluj`;
				}
				const rightCol = (!isAlly && hr.selfFp > 0) ? `<b class="${profCls}">${profSign}${FH.HTML.Format(hr.heldProfit)} BV</b>` : `<span style="color:#7dd3fc;font-weight:700;">${plTxt}</span>`;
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
			const otherLbl = isAlly ? `Ostatn\u00ed otev\u0159en\u00e9 budovy hr\u00e1\u010de (${evalData.otherOpenRows.length})` : `Ostatn\u00ed otev\u0159en\u00e9 budovy pod limitem (${evalData.otherOpenRows.length})`;
			h.push(`<button type="button" class="pm-ov-collapse" data-toggle="otheropen">${showOutOfRangeOpen ? '\u25BC' : '\u25B6'} ${otherLbl}</button>`);
			if (showOutOfRangeOpen) {
				for (const o of evalData.otherOpenRows) {
					const missTxt = isAlly ? `${FH.HTML.Format(o.remainingFp)} BV zb\u00fdv\u00e1` : (o.missingForP1 !== null ? `do limitu P1 chyb\u00ed +${FH.HTML.Format(o.missingForP1)} BV` : 'mimo dosah');
					h.push(`<div class="pm-ov-row"><div><b>${FH.HTML.escapeHtml(o.buildingName)}</b> (${o.level}\u2192${o.targetLevel})<br><small>${FH.HTML.Format(o.currentProgress)} / ${FH.HTML.Format(o.maxProgress)} BV</small></div><span style="color:#fcd34d;font-weight:700;">${missTxt}</span></div>`);
				}
			}
		}
		return h.join('');
	}

	function renderOverviewBoxContent(resultsOnly) {
		let $body = $('#pmSnipeOverviewBoxBody');
		if ($body.length === 0) $body = $('#pmSnipeOverviewBox');
		if ($body.length === 0) return;

		const radarHtml = buildRadarSectionHtml();
		if (!lastOverviewState || !lastOverviewState.rel?.allowed || !lastOverviewState.evalData) {
			$body.html(radarHtml || `<div class="pm-ov-empty">\u017d\u00e1dn\u00e9 nov\u011b zav\u0159en\u00e9 VB v Radaru \u2014 otev\u0159i seznam VB souseda nebo p\u0159\u00edtele.</div>`);
			return;
		}

		const rel = evaluateOwnerRelation(lastOverviewState.playerId);
		if (rel.allowed) {
			lastOverviewState.rel = rel;
			if (Boolean(rel.isFavorite) !== Boolean(lastOverviewState.evalData.isFavoriteAlly)) {
				lastOverviewState.evalData = evaluateOverviewRows(lastOverviewState.playerId, lastOverviewState.rawRows);
			}
		}
		const evalData = lastOverviewState.evalData;
		const multLabel = String(Math.round((1 + evalData.minPct / 100) * 1000) / 1000).replace('.', ',');

		if (resultsOnly && $body.find('#pm-ov-results-wrap').length > 0) {
			$body.find('#pm-ov-mult-lbl').html(`(${multLabel}&times;)`);
			$body.find('#pm-ov-results-wrap').html(buildOverviewResultsHtml(evalData));
			return;
		}

		const copperStr = String(Math.round(evalData.copperBoostPct * 10) / 10).replace('.', ',');
		const goldStr = String(Math.round(evalData.goldBoostPct * 10) / 10).replace('.', ',');
		const clanTxt = lastOverviewState.rel.clanName ? `\uD83D\uDEE1\uFE0F ${FH.HTML.escapeHtml(lastOverviewState.rel.clanName)}` : 'Bez cechu';
		const sndOn = isSnipeSoundEnabled();
		const sndBtnHtml = `<button type="button" class="pm-ov-sound-btn${sndOn ? '' : ' off'}" title="Zapnout / vypnout zvukov\u00e9 cinknut\u00ed p\u0159i n\u00e1lezu podhozu nebo zav\u0159en\u00ed VB">${sndOn ? '\uD83D\uDD14 Zvuk' : '\uD83D\uDD15 Zvuk'}</button>`;
		const isFav = Boolean(lastOverviewState.rel.isFavorite);

		const h = [];
		if (radarHtml) h.push(radarHtml);
		h.push(`<div class="pm-ov-banner${isFav ? ' fav-ally' : ''}"><div><span class="pm-ov-player-name">${FH.HTML.escapeHtml(lastOverviewState.rel.playerName)}</span><span class="pm-rel-badge${isFav ? ' fav' : ''}">${lastOverviewState.rel.relationLabel}</span><div class="pm-ov-clan">${clanTxt}</div></div>` +
			`<div style="text-align:right;font-size:12.5px;color:#e2e8f0;"><div>M\u011b\u010f: <b>${copperStr}%</b> \u00b7 Zlato: <b>${goldStr}%</b></div>${sndBtnHtml}</div></div>`);

		if (!isFav) {
			h.push(`<div class="pm-ov-filter-bar"><span>Filtr tip\u016f: min.</span><div>` +
				`<input type="number" id="pm-ov-min-fp" class="pm-ov-input" min="0" step="5" value="${evalData.minFp}" title="Minim\u00e1ln\u00ed \u010dist\u00fd zisk v BV"> <span>BV a</span> ` +
				`<input type="number" id="pm-ov-min-pct" class="pm-ov-input" min="0" step="0.5" value="${evalData.minPct}" title="Minim\u00e1ln\u00ed zhodnocen\u00ed vkladu v %"> ` +
				`<span>% <small id="pm-ov-mult-lbl" style="opacity:0.85;">(${multLabel}&times;)</small></span></div></div>`);
		}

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

		if (!rel.isFavorite && evalData.alertKeys.length > 0) {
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
			openOrUpdateOverviewWindow(false);
		} else if (sourceType === 'visit') {
			if ($('#pmSnipeOverviewBox').length > 0 || (!rel.isFavorite && evalData.candidates.length > 0)) {
				openOrUpdateOverviewWindow(false);
			}
		}
	}
