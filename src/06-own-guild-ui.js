// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function buildNahozPillsHtml(slotsArr, useOwnTable) {
		if (!Array.isArray(slotsArr) || slotsArr.length === 0) return '';
		const shown = slotsArr.slice(0, 3);
		const pills = shown.map(s => {
			const pctInfo = (useOwnTable && slotsArr.length === 1 && s.pct !== undefined) ? ` (${formatPctCz(s.pct)}%)` : '';
			if (s.deposit <= 0) return `<span class="pm-own-pos-lbl">P${s.place}: 0</span>`;
			return `<span class="pm-own-pos-lbl">P${s.place}${pctInfo}:</span>` +
				`<strong class="pm-own-nahoz-btn" data-copy-only="${s.deposit}" title="Kliknut\u00edm pouze zkop\u00edruje\u0161 n\u00e1hoz P${s.place} (${FH.HTML.Format(s.deposit)} BV) do schr\u00e1nky \u2014 bez veps\u00e1n\u00ed do tv\u00e9 budovy">${FH.HTML.Format(s.deposit)}</strong>`;
		});
		if (slotsArr.length > 3) pills.push(`<span class="pm-own-pos-lbl">+${slotsArr.length - 3}</span>`);
		return pills.join(' ');
	}

	function buildOwnGbBoxHtml(d) {
		const multBadge = d.isGold ? buildGoldSwitchHtml(d.goldCfg) : buildOwnCopperSwitchHtml(d.copperCfg);
		const topBar = `<div class="pm-own-top"><span class="pm-own-title">\uD83D\uDEE1\uFE0F Poji\u0161t\u011bn\u00ed</span>${multBadge}</div>`;

		if (d.lockedLevel) {
			return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><span class="pm-own-action-lbl">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}
		if (d.phase === 'DONE') {
			return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><span class="pm-own-status ok">\u2705 \u00darove\u0148 dokon\u010dena</span></div></div>`;
		}

		let leftHtml = '';
		let actionLabel = '';
		let btnTitle = '';

		if (d.phase === 'SECURE_NOW') {
			leftHtml = buildNahozPillsHtml(d.securedNowSlots, d.useOwnTable);
			actionLabel = `Pojistit ${d.secureRangeLabel}:`;
			btnTitle = `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00e9 poji\u0161t\u011bn\u00ed pro ${d.secureRangeLabel} (${FH.HTML.Format(d.copyFp)} BV)`;
		} else if (d.phase === 'SECURED_NEXT_POS') {
			leftHtml = `<span class="pm-own-status ok">\u2705 ${d.securedRangeLabel}</span> ` + buildNahozPillsHtml(d.waitingSlots, false);
			actionLabel = `Dal\u0161\u00ed P${d.nextPlace}:`;
			btnTitle = `${d.securedRangeLabel} u\u017e je poji\u0161t\u011bno. Dal\u0161\u00ed poji\u0161t\u011bn\u00ed pro P${d.nextPlace}: ${FH.HTML.Format(d.copyFp)} BV (n\u00e1hoz P${d.nextPlace}: ${FH.HTML.Format(d.nextExpectedDeposit)} BV)`;
		} else if (d.phase === 'SECURED_FINISH') {
			leftHtml = `<span class="pm-own-status ok">\u2705 ${d.securedRangeLabel}</span> ` + buildNahozPillsHtml(d.waitingSlots, false);
			actionLabel = d.exactAfterWait ? `Doplatit po ${d.securedRangeLabel}:` : `Doplatit:`;
			btnTitle = `\u010c\u00e1stka pro doplacen\u00ed \u00farovn\u011b (${FH.HTML.Format(d.copyFp)} BV)`;
		} else {
			leftHtml = `<span class="pm-own-status ok">\u2705 V\u0161e obsazeno</span>`;
			actionLabel = `Doplatit:`;
			btnTitle = `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00fd doplatek \u00farovn\u011b (${FH.HTML.Format(d.copyFp)} BV)`;
		}

		return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><div class="pm-own-left">${leftHtml}</div>` +
			`<div class="pm-own-right"><span class="pm-own-action-lbl">${actionLabel}</span>` +
			`<strong class="pm-big-copy-btn copy-fp clickable" data-copy="${d.copyFp}" title="${btnTitle}">${FH.HTML.Format(d.copyFp)}</strong></div></div></div>`;
	}

	function formatGuildSecBadge(sec) {
		if (!sec) return '-';
		if (sec.status === 'LEVELS_GB') {
			const extra = sec.exceedsRemaining ? ` (zb\u00fdv\u00e1 ${FH.HTML.Format(sec.maxPossibleTopUp)})` : '';
			return `<span class="pm-sec-badge level">\u26A0\uFE0F Dokon\u010d\u00ed \u00farove\u0148${extra}</span>`;
		}
		if (sec.status === 'SECURED') return `<span class="pm-sec-badge safe">\u2705 Ji\u0161t\u011bno</span>`;
		const miss = sec.missingFp ? ` (+${FH.HTML.Format(sec.missingFp)})` : '';
		return `<span class="pm-sec-badge unsafe">\u274C Nepoji\u0161t\u011bno${miss}</span>`;
	}

	function buildGuildGbBoxHtml(d) {
		const multStr = formatMultCz(d.targetMult);
		const rightSwitch = d.isGold ? buildGoldSwitchHtml(d.goldCfg) : '';
		if (d.lockedLevel) {
			return `<div id="pm-guild-box"><div class="pm-guild-head"><span><span class="pm-guild-title">\uD83D\uDEE1\uFE0F Cechovn\u00ed n\u00e1hoz</span> <span class="pm-rel-badge">Cech</span></span><span style="font-size:13px;font-weight:700;">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}
		const out = [`<div id="pm-guild-box"><div class="pm-guild-head"><span><span class="pm-guild-title">\uD83D\uDEE1\uFE0F Cechovn\u00ed n\u00e1hoz</span><span class="pm-rel-badge">Cech</span><span class="pm-snipe-bonus">(${multStr}&times;)</span></span>${rightSwitch}</div>`];
		if (d.rows.length === 0) {
			out.push(`<div class="pm-snipe-empty">V\u0161echny odm\u011bnov\u00e9 pozice jsou u\u017e obsazen\u00e9.</div></div>`);
			return out.join('');
		}
		out.push(`<table class="foe-table pm-guild-table"><thead><tr><th>#</th><th class="text-center">N\u00e1hoz (${multStr}&times;)</th><th class="text-center">Z\u00e1klad</th><th class="text-center">Ji\u0161t\u011bn\u00ed</th></tr></thead><tbody>`);
		for (const row of d.rows) {
			const badgeHtml = formatGuildSecBadge(row.sec);
			if (row.rowType === 'SELF_HELD') {
				out.push(`<tr class="bg-blue"><td class="pm-place-cell">\uD83D\uDCCD P${row.place}</td><td class="text-center"><b>Dr\u017e\u00ed\u0161 (${FH.HTML.Format(row.selfContribution)})</b></td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else if (row.rowType === 'LOWER_FREE') {
				out.push(`<tr class="text-grey"><td class="pm-place-cell">P${row.place}</td><td class="text-center"><small>voln\u00e1 (${FH.HTML.Format(row.fullTarget)})</small></td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else {
				const rowCls = row.isSelfPartial ? 'bg-blue' : (row.sec.status === 'SECURED' ? 'bg-green' : '');
				const warnTitle = row.sec.status === 'LEVELS_GB' ? 'Pozor: tento vklad rovnou dokon\u010d\u00ed \u00farove\u0148 budovy! ' : '';
				const btnLabel = row.selfContribution > 0 ? `+${FH.HTML.Format(row.topUp)} <small style="font-size:12.5px;font-weight:600;">(=${FH.HTML.Format(row.fullTarget)})</small>` : `${FH.HTML.Format(row.topUp)}`;
				out.push(`<tr class="${rowCls}"><td class="pm-place-cell">${row.isSelfPartial ? '\uD83D\uDCCD ' : ''}P${row.place}</td><td class="text-center"><strong class="pm-guild-copy copy-fp clickable" data-copy="${row.topUp}" title="${warnTitle}Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 cechovn\u00ed n\u00e1hoz (${FH.HTML.Format(row.topUp)} BV)">${btnLabel}</strong></td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			}
		}
		out.push(`</tbody></table></div>`);
		return out.join('');
	}

	function switchActiveOwnGbToTableMode() {
		const ent = FH.Main?.CurrentGB?.Entity;
		if (!ent || !FH.Player?.ID || parseInt(ent.player_id, 10) !== parseInt(FH.Player.ID, 10)) return;
		const isGold = isGoldTierForLevel(ent.cityentity_id, parseInt(ent.level, 10) || 0, FH.Main?.CurrentGB?.Tier);
		FH.Storage.setItem(isGold ? STORAGE_OWN_GOLD_MODE_KEY : STORAGE_OWN_COPPER_MODE_KEY, 'table');
	}

	function refreshOwnBoxInPlace() {
		const $body = $('#OwnPartBoxBody');
		if ($body.length === 0) return;
		const ownOrGuild = computeOwnOrGuildData();
		if (!ownOrGuild || ownOrGuild.boxMode !== 'own') return;
		injectStyles();
		const html = buildOwnGbBoxHtml(ownOrGuild);
		const $existing = $body.find('#pm-own-box');
		if ($existing.length > 0) $existing.replaceWith(html);
		else renderIntoOwnPartBox();
	}

	function scheduleOwnBoxRefresh(delayMs) {
		if (ownTableSyncTimer) clearTimeout(ownTableSyncTimer);
		ownTableSyncTimer = setTimeout(() => { ownTableSyncTimer = null; refreshOwnBoxInPlace(); }, delayMs || 35);
	}

	function renderIntoOwnPartBox() {
		const $body = $('#OwnPartBoxBody');
		if ($body.length === 0) return;
		$body.find('#pm-snipe-box, #pm-own-box, #pm-guild-box').remove();

		let html = '';
		const ownOrGuild = computeOwnOrGuildData();
		if (ownOrGuild) {
			injectStyles();
			html = ownOrGuild.boxMode === 'own' ? buildOwnGbBoxHtml(ownOrGuild) : buildGuildGbBoxHtml(ownOrGuild);
		} else {
			const snipe = computeSnipeData(true);
			if (!snipe) return;
			injectStyles();
			html = buildSnipeBoxHtml(snipe);
		}

		const $ownPartTable = $body.find('#OwnPartTable');
		if ($ownPartTable.length > 0) { $ownPartTable.before(html); return; }
		const $calcTable = $body.find('#costTableFordern');
		if ($calcTable.length > 0) { $calcTable.before(html); return; }
		$body.prepend(html);
	}

	function hookCalculators() {
		if (typeof Parts !== 'undefined' && typeof Parts.CalcBody === 'function' && !Parts.CalcBody.__pmWrapped) {
			const origCalcBody = Parts.CalcBody;
			const wrappedCalcBody = async function (...args) {
				const res = await origCalcBody.apply(this, args);
				try {
					const curEnt = FH.Main?.CurrentGB?.Entity;
					if (curEnt) $('#OwnPartBoxBody #OwnPartTable').attr('data-pm-gb-key', `${curEnt.id}_${curEnt.level}`);
					renderIntoOwnPartBox();
				} catch (err) { console.error('[PM-Podhozy] Chyba pri vykresleni v Parts:', err); }
				return res;
			};
			wrappedCalcBody.__pmWrapped = true;
			Parts.CalcBody = wrappedCalcBody;
		}

		if (typeof Calculator !== 'undefined' && typeof Calculator.BuildTable === 'function' && !Calculator.BuildTable.__pmWrapped) {
			const origBuildTable = Calculator.BuildTable;
			const wrappedBuildTable = function (...args) {
				const res = origBuildTable.apply(this, args);
				try { renderIntoOwnPartBox(); } catch (err) { console.error('[PM-Podhozy] Chyba pri vykresleni v Calculator:', err); }
				return res;
			};
			wrappedBuildTable.__pmWrapped = true;
			Calculator.BuildTable = wrappedBuildTable;
		}

		$(document).off('click.pmPodhozy').on('click.pmPodhozy', '#OwnPartBox .pm-snipe-toggle-all', function (e) {
			e.preventDefault(); e.stopPropagation();
			const cur = FH.Storage.getItem(STORAGE_SHOW_ALL_KEY) === 'true';
			FH.Storage.setItem(STORAGE_SHOW_ALL_KEY, cur ? 'false' : 'true');
			renderIntoOwnPartBox();
		});

		$(document).off('click.pmOwnNahozCopy').on('click.pmOwnNahozCopy', '#OwnPartBox .pm-own-nahoz-btn', function (e) {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
			const $btn = $(this);
			const val = $btn.attr('data-copy-only');
			if (!val) return;
			copyFpToClipboard(val);
			$btn.addClass('copied');
			setTimeout(() => $btn.removeClass('copied'), 850);
		});

		$(document).off('click.pmGoldMult').on('click.pmGoldMult', '#OwnPartBox .pm-gold-mult-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const mode = String($(this).data('gold-mode') || '');
			const scope = String($(this).data('pm-scope') || '');
			if (scope === 'own-gold' && (mode === 'table' || mode === '1.2' || mode === 'mine' || mode === '1.5')) {
				FH.Storage.setItem(STORAGE_OWN_GOLD_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'own-copper' && (mode === '2.0' || mode === 'table')) {
				FH.Storage.setItem(STORAGE_OWN_COPPER_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (mode === '1.2' || mode === 'mine' || mode === '1.5') {
				FH.Storage.setItem(STORAGE_GOLD_MODE_KEY, mode); renderIntoOwnPartBox();
			}
		});

		$(document).off('input.pmOwnTbl change.pmOwnTbl keyup.pmOwnTbl').on('input.pmOwnTbl change.pmOwnTbl keyup.pmOwnTbl', '#OwnPartBox #OwnPartTable input', function () {
			switchActiveOwnGbToTableMode();
			refreshOwnBoxInPlace();
			scheduleOwnBoxRefresh(50);
		});

		$(document).off('click.pmOwnPresets').on('click.pmOwnPresets', '#OwnPartBox button, #OwnPartBox .btn', function (e) {
			if ($(e.target).closest('#pm-own-box, #pm-guild-box, #pm-snipe-box').length > 0) return;
			const txt = $(this).text().trim();
			if (/^\d+(?:[.,]\d+)?\s*%$/.test(txt)) switchActiveOwnGbToTableMode();
			scheduleOwnBoxRefresh(25);
			setTimeout(refreshOwnBoxInPlace, 110);
		});

		$(document).off('click.pmOtherTips').on('click.pmOtherTips', '#OwnPartBox .pm-other-tips-bar', function (e) {
			e.preventDefault(); e.stopPropagation(); openOrUpdateOverviewWindow();
		});

		$(document).off('click.pmOvCopy').on('click.pmOvCopy', '#pmSnipeOverviewBox .pm-ov-copy-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const $btn = $(this);
			const val = $btn.data('copy');
			if (!val) return;
			copyFpToClipboard(val);
			$btn.addClass('copied');
			setTimeout(() => $btn.removeClass('copied'), 900);
		});

		$(document).off('click.pmOvSound').on('click.pmOvSound', '#pmSnipeOverviewBox .pm-ov-sound-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const nextOn = !isSnipeSoundEnabled();
			setSnipeSoundEnabled(nextOn);
			$(this).toggleClass('off', !nextOn).text(nextOn ? '\uD83D\uDD14 Zvuk' : '\uD83D\uDD15 Zvuk');
			if (nextOn) playSnipeChime(true);
		});

		$(document).off('click.pmOvCollapse').on('click.pmOvCollapse', '#pmSnipeOverviewBox .pm-ov-collapse', function (e) {
			e.preventDefault(); e.stopPropagation();
			const target = $(this).data('toggle');
			if (target === 'unchanged') showUnchangedIdle = !showUnchangedIdle;
			else if (target === 'otheropen') showOutOfRangeOpen = !showOutOfRangeOpen;
			renderOverviewBoxContent(true);
		});

		$(document).off('input.pmOvFilter change.pmOvFilter').on('input.pmOvFilter change.pmOvFilter', '#pmSnipeOverviewBox #pm-ov-min-fp, #pmSnipeOverviewBox #pm-ov-min-pct', function (e) {
			const rawFpStr = String($('#pm-ov-min-fp').val() ?? '').trim();
			const rawPctStr = String($('#pm-ov-min-pct').val() ?? '').trim().replace(',', '.');
			const isCommit = e.type === 'change';
			if (rawFpStr !== '' || isCommit) {
				let nextFp = parseInt(rawFpStr, 10);
				if (Number.isNaN(nextFp) || nextFp < 0) nextFp = isCommit ? DEFAULT_MIN_PROFIT_FP : 0;
				FH.Storage.setItem(STORAGE_MIN_PROFIT_FP_KEY, String(nextFp));
			}
			if (rawPctStr !== '' || isCommit) {
				let nextPct = parseFloat(rawPctStr);
				if (Number.isNaN(nextPct) || nextPct < 0) nextPct = isCommit ? DEFAULT_MIN_PROFIT_PCT : 0;
				FH.Storage.setItem(STORAGE_MIN_PROFIT_PCT_KEY, String(nextPct));
			}
			if (overviewFilterTimer) clearTimeout(overviewFilterTimer);
			overviewFilterTimer = setTimeout(() => {
				overviewFilterTimer = null;
				if (lastOverviewState) {
					lastOverviewState.evalData = evaluateOverviewRows(lastOverviewState.playerId, lastOverviewState.rawRows);
					renderOverviewBoxContent(true);
				}
				if ($('#OwnPartBox').length > 0) renderIntoOwnPartBox();
			}, isCommit ? 0 : 120);
		});
	}

	setupNetworkTrackers();
	hookCalculators();

	globalThis.PMPodhozy = {
		render: renderIntoOwnPartBox,
		openOverview: openOrUpdateOverviewWindow,
		closeOverview: closeOverviewWindowIfOpen,
		evaluateOwnerRelation,
		playChime: () => playSnipeChime(true)
	};
