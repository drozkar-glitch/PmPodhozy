// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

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

		$(document).off('click.pmFavStar').on('click.pmFavStar', '#OwnPartBox .set-favorite', function () {
			const favPid = parseInt($(this).data('player-id') || FH.Main?.CurrentGB?.Entity?.player_id, 10) || 0;
			setTimeout(() => {
				if (favPid && isFavoritePlayer(favPid)) {
					if (lastOverviewState && lastOverviewState.playerId === favPid) lastOverviewState = null;
					closeOverviewWindowIfOpen();
				}
				if ($('#OwnPartBoxBody').length > 0) renderIntoOwnPartBox();
				if ($('#pmSnipeOverviewBox').length > 0) renderOverviewBoxContent(false);
			}, 45);
		});

		$(document).off('click.pmPodhozy').on('click.pmPodhozy', '#OwnPartBox .pm-snipe-toggle-all', function (e) {
			e.preventDefault(); e.stopPropagation();
			const cur = FH.Storage.getItem(STORAGE_SHOW_ALL_KEY) === 'true';
			FH.Storage.setItem(STORAGE_SHOW_ALL_KEY, cur ? 'false' : 'true');
			renderIntoOwnPartBox();
		});

		$(document).off('click.pmOverfundToggle').on('click.pmOverfundToggle', '#OwnPartBox .pm-overfund-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const gbKey = String($(this).attr('data-gb-key') || '');
			if (!gbKey) return;
			guildReduceEnabledGbKey = (guildReduceEnabledGbKey === gbKey) ? '' : gbKey;
			refreshActiveBoxInPlace();
		});

		$(document).off('click.pmOwnNahozCopy').on('click.pmOwnNahozCopy', '#OwnPartBox .pm-own-nahoz-btn', function (e) {
			e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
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
			if (mode === 'table') manualTableOverrideGbKey = '';
			if (scope === 'own-gold' && (mode === 'table' || mode === '1.2' || mode === 'mine' || mode === '1.5')) {
				FH.Storage.setItem(STORAGE_OWN_GOLD_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'own-copper' && (mode === 'table' || mode === '1.9' || mode === '1.99' || mode === '2.0')) {
				FH.Storage.setItem(STORAGE_OWN_COPPER_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'guild-copper' && (mode === '2.0' || mode === 'table')) {
				FH.Storage.setItem(STORAGE_GUILD_COPPER_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'guild-gold' && (mode === 'table' || mode === '1.2' || mode === 'mine' || mode === '1.5')) {
				FH.Storage.setItem(STORAGE_GOLD_MODE_KEY, mode); renderIntoOwnPartBox();
			}
		});

		$(document).off('input.pmOwnTbl change.pmOwnTbl keyup.pmOwnTbl').on('input.pmOwnTbl change.pmOwnTbl keyup.pmOwnTbl', '#OwnPartBox #OwnPartTable input, #OwnPartBox #costFactor', function () {
			if (!String(this.className || '').includes('ext-part-input')) switchActiveGbToTableMode(true);
			refreshActiveBoxInPlace();
			scheduleActiveBoxRefresh(50);
		});

		$(document).off('change.pmLockTrust').on('change.pmLockTrust', '#OwnPartBox .lockexistingpayments, #OwnPartBox .trustexistingpayments', function () {
			scheduleActiveBoxRefresh(20);
			setTimeout(refreshActiveBoxInPlace, 90);
		});

		$(document).off('click.pmOwnPresets').on('click.pmOwnPresets', '#OwnPartBox button, #OwnPartBox .btn', function (e) {
			if ($(e.target).closest('#pm-own-box, #pm-guild-box, #pm-snipe-box').length > 0) return;
			const txt = $(this).text().trim();
			if (/^\d+(?:[.,]\d+)?\s*%$/.test(txt)) switchActiveGbToTableMode(true);
			scheduleActiveBoxRefresh(25);
			setTimeout(refreshActiveBoxInPlace, 110);
		});

		$(document).off('click.pmLockPlace').on('click.pmLockPlace', '#OwnPartBox td.lockablePlace, #OwnPartBox td.lockedPlace', function () {
			scheduleActiveBoxRefresh(25);
			setTimeout(refreshActiveBoxInPlace, 90);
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

	if (typeof FH === 'undefined' || !FH || !FH.proxy || !FH.Storage) {
		console.warn('[PM-Podhozy] Forge Hammer (FH) neni pripraven, doplnek se nespustil.');
		globalThis.__PM_PODHOZY_LOADED__ = false;
	} else {
		try { FH.Storage.removeItem?.('PM_Podhozy_ClosedRadar_' + getWorldCode()); } catch (_) {}
		setupNetworkTrackers();
		hookCalculators();

		globalThis.PMPodhozy = {
			render: renderIntoOwnPartBox,
			openOverview: () => openOrUpdateOverviewWindow(),
			closeOverview: closeOverviewWindowIfOpen,
			evaluateOwnerRelation,
			isFavoritePlayer,
			playChime: () => playSnipeChime(true)
		};
	}
