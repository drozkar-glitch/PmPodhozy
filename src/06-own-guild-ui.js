// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function buildNahozPillsHtml(slotsArr, useOwnTable) {
		if (!Array.isArray(slotsArr) || slotsArr.length === 0) return '';
		const shown = slotsArr.slice(0, 3);
		const pills = shown.map(s => {
			const pctInfo = (useOwnTable && slotsArr.length === 1 && s.pct !== undefined) ? ` (${formatPctCz(s.pct)}%)` : '';
			const warnMark = s.levelsGb ? ' \u26A0\uFE0F' : '';
			if (s.deposit <= 0) return `<span class="pm-own-pos-lbl">P${s.place}: 0</span>`;
			return `<span class="pm-own-pos-lbl">P${s.place}${pctInfo}:</span>` +
				`<strong class="pm-own-nahoz-btn" data-copy-only="${s.deposit}" title="Kliknut\u00edm pouze zkop\u00edruje\u0161 n\u00e1hoz P${s.place} (${FH.HTML.Format(s.deposit)} BV) do schr\u00e1nky \u2014 bez veps\u00e1n\u00ed do tv\u00e9 budovy">${FH.HTML.Format(s.deposit)}${warnMark}</strong>`;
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
		let waitBtnCls = '';

		if (d.phase === 'SECURE_NOW') {
			leftHtml = buildNahozPillsHtml(d.securedNowSlots, d.useOwnTable);
			actionLabel = d.hasPreLock ? `Dojistit + ${d.secureRangeLabel}:` : `Pojistit ${d.secureRangeLabel}:`;
			btnTitle = `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00e9 poji\u0161t\u00ed hned te\u010f pro ${d.secureRangeLabel} (${FH.HTML.Format(d.copyFp)} BV)`;
		} else if (d.phase === 'TIGHT_LEVEL') {
			const maxPill = d.maxNoClose > 0
				? ` <span class="pm-own-pos-lbl">max bez zav\u0159en\u00ed:</span> <strong class="pm-own-nahoz-btn" data-copy-only="${d.maxNoClose}" title="Maxim\u00e1ln\u00ed vklad na P${d.waitingPlace} bez zav\u0159en\u00ed \u00farovn\u011b (${FH.HTML.Format(d.maxNoClose)} BV)">${FH.HTML.Format(d.maxNoClose)}</strong>`
				: '';
			leftHtml = `<span class="pm-own-status wait">\u26A0\uFE0F P${d.waitingPlace} pln\u00fd (${FH.HTML.Format(d.fullWant)}) zav\u0159e VB</span>${maxPill}`;
			actionLabel = `Doplatit:`;
			btnTitle = `Zb\u00fdv\u00e1 ${FH.HTML.Format(d.copyFp)} BV do konce \u00farovn\u011b (pln\u00fd n\u00e1hoz P${d.waitingPlace} = ${FH.HTML.Format(d.fullWant)} BV se nevejde bez zav\u0159en\u00ed)`;
		} else if (d.phase === 'SECURED_NEXT_POS') {
			leftHtml = `<span class="pm-own-status ok">\u2705 ${d.securedRangeLabel}</span> ` + buildNahozPillsHtml(d.waitingSlots, false);
			actionLabel = `\u23F3 Po ${d.securedRangeLabel} \u2192 P${d.nextPlace}:`;
			btnTitle = `POZOR: ${d.securedRangeLabel} u\u017e je poji\u0161t\u011bno \u2014 tuto \u010d\u00e1stku (${FH.HTML.Format(d.copyFp)} BV pro P${d.nextPlace}) vkl\u00e1dej A\u017d PO obsazen\u00ed ${d.securedRangeLabel}, jinak odhal\u00ed\u0161 ${d.securedRangeLabel} na podhoz!`;
			waitBtnCls = ' pm-wait-copy-btn';
		} else if (d.phase === 'SECURED_FINISH') {
			leftHtml = `<span class="pm-own-status ok">\u2705 ${d.securedRangeLabel}</span> ` + buildNahozPillsHtml(d.waitingSlots, false);
			actionLabel = d.exactAfterWait ? `\u23F3 Po ${d.securedRangeLabel} doplatit:` : `\u23F3 Po ${d.securedRangeLabel}:`;
			btnTitle = `POZOR: Doplatek \u00farovn\u011b (${FH.HTML.Format(d.copyFp)} BV) vkl\u00e1dej A\u017d PO obsazen\u00ed ${d.securedRangeLabel}!`;
			waitBtnCls = ' pm-wait-copy-btn';
		} else {
			leftHtml = `<span class="pm-own-status ok">\u2705 V\u0161e obsazeno</span>`;
			actionLabel = `Doplatit:`;
			btnTitle = `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00fd doplatek \u00farovn\u011b (${FH.HTML.Format(d.copyFp)} BV)`;
		}

		return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><div class="pm-own-left">${leftHtml}</div>` +
			`<div class="pm-own-right"><span class="pm-own-action-lbl">${actionLabel}</span>` +
			`<strong class="pm-big-copy-btn copy-fp clickable${waitBtnCls}" data-copy="${d.copyFp}" title="${btnTitle}">${FH.HTML.Format(d.copyFp)}</strong></div></div></div>`;
	}

	function formatGuildSecBadge(sec) {
		if (!sec) return '-';
		if (sec.status === 'BLOCKED_CLOSE') {
			return `<span class="pm-sec-badge blocked">\u26D4 Nelze (zav\u0159e VB)</span>`;
		}
		if (sec.status === 'LEVELS_GB') {
			const extra = sec.exceedsRemaining ? ` (max ${FH.HTML.Format(sec.maxPossibleTopUp)})` : '';
			return `<span class="pm-sec-badge blocked">\u26D4 Zav\u0159elo by VB${extra}</span>`;
		}
		if (sec.status === 'SECURED') return `<span class="pm-sec-badge safe">\u2705 Ji\u0161t\u011bno</span>`;
		const miss = sec.missingFp ? ` (+${FH.HTML.Format(sec.missingFp)})` : '';
		return `<span class="pm-sec-badge unsafe">\u274C Nepoji\u0161t\u011bno${miss}</span>`;
	}

	function buildGuildChatBarHtml(gc) {
		if (!gc) return '';
		const parts = [`<span class="pm-chat-thread" title="${FH.HTML.escapeHtml(gc.threadFullTitle || gc.threadTitle)}">\uD83D\uDCAC ${FH.HTML.escapeHtml(gc.threadTitle)}</span>`];
		if (gc.matchedGb) {
			if (gc.batchSize > 1) {
				parts.push(`<span class="pm-chat-pill batch" title="Majitel vlo\u017eil ${gc.batchSize} budov najednou (${gc.batchPos}. budova shora)">\uD83D\uDCE6 D\u00e1vka ${gc.batchPos}/${gc.batchSize}</span>`);
			}
			if (gc.hasExplicitOffer && gc.offerLabel) {
				parts.push(`<span class="pm-chat-pill offer">Vyps\u00e1no: ${FH.HTML.escapeHtml(gc.offerLabel)}</span>`);
			} else {
				parts.push(`<span class="pm-chat-pill muted">V chatu</span>`);
			}
			if (Array.isArray(gc.myClaimedPlaces) && gc.myClaimedPlaces.length > 0) {
				const myLbl = FH.HTML.escapeHtml(gc.myPlayerName || 'Ty');
				parts.push(`<span class="pm-chat-pill mine">\uD83C\uDFAF ${myLbl}: ${gc.myClaimedPlaces.map(p => 'P' + p).join(', ')}</span>`);
			}
			if (Array.isArray(gc.pendingOtherList) && gc.pendingOtherList.length > 0) {
				for (const item of gc.pendingOtherList.slice(0, 3)) {
					parts.push(`<span class="pm-chat-pill warn" title="Zapsal pozici v cechovn\u00edm chatu, ale zat\u00edm nem\u00e1 vlo\u017een\u00fd pln\u00fd n\u00e1hoz">\u26A0\uFE0F P${item.place}: ${FH.HTML.escapeHtml(item.playerName)}</span>`);
				}
			}
		} else if (gc.threadRate) {
			parts.push(`<span class="pm-chat-pill muted">Sazba vl\u00e1kna: ${formatMultCz(gc.threadRate.mult)}&times;</span>`);
		}
		return `<div class="pm-guild-chat-bar">${parts.join('')}</div>`;
	}

	function buildGuildGbBoxHtml(d) {
		const isAlly = d.boxMode === 'ally';
		const boxCls = isAlly ? ' class="pm-ally-box"' : '';
		const titleTxt = isAlly ? '\u2B50 Pln\u00fd n\u00e1hoz' : '\uD83D\uDEE1\uFE0F Cechovn\u00ed n\u00e1hoz';
		const badgeCls = isAlly ? 'pm-rel-badge fav' : 'pm-rel-badge';
		const badgeTxt = isAlly ? FH.HTML.escapeHtml(d.rel?.relationLabel || '\u2605 Mimo cech') : 'Cech';
		const tierLbl = d.isGold ? '\uD83D\uDFE1' : '\uD83D\uDFE4';
		const multStr = formatMultCz(d.targetMult);
		const rightSwitch = d.isGold ? buildGoldSwitchHtml(d.goldCfg) : buildGuildCopperSwitchHtml(d.copperCfg);
		const guildChat = !isAlly ? (d.guildChat || null) : null;

		if (d.lockedLevel) {
			return `<div id="pm-guild-box"${boxCls}><div class="pm-guild-head"><span><span class="pm-guild-title">${titleTxt}</span> <span class="${badgeCls}">${badgeTxt}</span></span><span style="font-size:13px;font-weight:700;">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}

		const out = [`<div id="pm-guild-box"${boxCls}><div class="pm-guild-head"><span><span class="pm-guild-title">${titleTxt}</span><span class="${badgeCls}">${badgeTxt}</span><span class="pm-snipe-bonus">(${tierLbl} ${multStr}&times;)</span></span>${rightSwitch}</div>`];
		if (guildChat) out.push(buildGuildChatBarHtml(guildChat));
		if (d.rows.length === 0) {
			out.push(`<div class="pm-snipe-empty">V\u0161echny odm\u011bnov\u00e9 pozice jsou u\u017e obsazen\u00e9.</div></div>`);
			return out.join('');
		}

		const myNameEsc = FH.HTML.escapeHtml(guildChat?.myPlayerName || FH.Player?.Name || 'Ty');
		out.push(`<table class="foe-table pm-guild-table"><thead><tr><th>#</th><th class="text-center">N\u00e1hoz (${multStr}&times;)</th><th class="text-center">Z\u00e1klad</th><th class="text-center">Ji\u0161t\u011bn\u00ed</th></tr></thead><tbody>`);
		for (const row of d.rows) {
			const badgeHtml = formatGuildSecBadge(row.sec);
			const chatSlot = (guildChat && guildChat.matchedGb) ? (guildChat.slots?.[row.place] || null) : null;
			const otherNames = (chatSlot && chatSlot.otherClaims.length > 0)
				? chatSlot.otherClaims.map(c => c.partialFp > 0 ? `${FH.HTML.escapeHtml(c.playerName)} (${FH.HTML.Format(c.partialFp)})` : FH.HTML.escapeHtml(c.playerName)).join(', ')
				: '';
			const otherNamesRaw = (chatSlot && chatSlot.otherClaims.length > 0)
				? chatSlot.otherClaims.map(c => c.playerName).join(', ')
				: '';
			const mineTakesPriority = Boolean(chatSlot?.isMine && (!otherNames || chatSlot?.sharedBatchOk));
			const hasHardOtherConflict = Boolean(otherNames && !mineTakesPriority);
			let chatNoteHtml = '';
			if (mineTakesPriority) {
				const sharedNote = otherNames ? ` <small style="color:#cbd5e1;font-weight:600;">(v d\u00e1vce i ${otherNames})</small>` : '';
				chatNoteHtml = `<span class="pm-chat-note mine">\uD83C\uDFAF V chatu: ${myNameEsc}${sharedNote}</span>`;
			} else if (otherNames) {
				const alsoMine = chatSlot?.isMine ? ` (i ${myNameEsc})` : '';
				chatNoteHtml = `<span class="pm-chat-note warn">\u26A0\uFE0F V chatu: ${otherNames}${alsoMine}</span>`;
			} else if (chatSlot?.isUnoffered) {
				chatNoteHtml = `<span class="pm-chat-note unoffered">\uD83D\uDD12 Nevyps\u00e1no${guildChat.offerLabel ? ' (' + FH.HTML.escapeHtml(guildChat.offerLabel) + ')' : ''}</span>`;
			}

			if (row.rowType === 'SELF_HELD') {
				out.push(`<tr class="bg-blue"><td class="pm-place-cell">\uD83D\uDCCD P${row.place}</td><td class="text-center"><b>Dr\u017e\u00ed\u0161 (${FH.HTML.Format(row.selfContribution)})</b>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else if (row.rowType === 'LOWER_FREE') {
				const freeLbl = row.blockedClose ? 'nelze (1 BV)' : `voln\u00e1 (${FH.HTML.Format(row.effTarget)})`;
				const trCls = hasHardOtherConflict ? 'text-grey pm-row-chat-taken' : (chatSlot?.isUnoffered ? 'text-grey pm-row-chat-unoffered' : 'text-grey');
				out.push(`<tr class="${trCls}"><td class="pm-place-cell">P${row.place}</td><td class="text-center"><small>${freeLbl}</small>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else if (row.rowType === 'BLOCKED_CLOSE') {
				const trCls = chatSlot?.isUnoffered ? 'text-grey pm-row-chat-unoffered' : 'text-grey';
				out.push(`<tr class="${trCls}"><td class="pm-place-cell">P${row.place}</td><td class="text-center"><small>pln\u00fd ${FH.HTML.Format(row.fullTarget)} (zb\u00fdv\u00e1 ${FH.HTML.Format(row.actualRemaining)})</small>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else {
				let rowCls = row.isSelfPartial ? 'bg-blue' : (row.sec.status === 'SECURED' ? 'bg-green' : '');
				let btnExtraCls = '';
				if (hasHardOtherConflict) {
					rowCls = 'pm-row-chat-taken';
					btnExtraCls = ' chat-warn';
				} else if (mineTakesPriority) {
					rowCls = row.isSelfPartial ? 'bg-blue pm-row-chat-mine' : 'pm-row-chat-mine';
				} else if (chatSlot?.isUnoffered) {
					rowCls = (rowCls ? rowCls + ' ' : '') + 'pm-row-chat-unoffered';
					btnExtraCls = ' chat-unoffered';
				}
				const btnLabel = row.selfContribution > 0
					? `+${FH.HTML.Format(row.topUp)} <small style="font-size:12.5px;font-weight:600;">(=${FH.HTML.Format(row.effTarget)})</small>`
					: `${FH.HTML.Format(row.topUp)}`;
				const redNote = row.reduced ? `<span class="pm-reduced-note">kr\u00e1ceno z ${FH.HTML.Format(row.fullTarget)} (p\u0159ehozeno)</span>` : '';
				let tTip = row.reduced
					? `P\u0159ehozen\u00e1 VB: kr\u00e1ceno z ${FH.HTML.Format(row.fullTarget)} na poji\u0161t\u011bn\u00fdch ${FH.HTML.Format(row.effTarget)} BV (nech\u00e1v\u00e1 m\u00edsto pro ni\u017e\u0161\u00ed pozice a min. 1 BV v budov\u011b)`
					: `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 n\u00e1hoz (${FH.HTML.Format(row.topUp)} BV)`;
				if (hasHardOtherConflict && otherNamesRaw) {
					tTip = `POZOR: Pozici P${row.place} si v cechovn\u00edm chatu u\u017e zapsal ${FH.HTML.escapeHtml(otherNamesRaw)}! (${tTip})`;
				} else if (chatSlot?.isUnoffered) {
					tTip = `POZOR: Majitel v chatu vypsal jen ${FH.HTML.escapeHtml(guildChat.offerLabel || 'jin\u00e9 pozice')} \u2014 P${row.place} nebyla vyps\u00e1na! (${tTip})`;
				}
				out.push(`<tr class="${rowCls}"><td class="pm-place-cell">${row.isSelfPartial ? '\uD83D\uDCCD ' : ''}P${row.place}</td><td class="text-center"><strong class="pm-guild-copy copy-fp clickable${btnExtraCls}" data-copy="${row.topUp}" title="${tTip}">${btnLabel}</strong>${redNote}${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			}
		}
		out.push(`</tbody></table></div>`);
		return out.join('');
	}

	function switchActiveGbToTableMode(markManualOverride) {
		const gb = FH.Main?.CurrentGB;
		const ent = gb?.Entity;
		if (!ent) return;
		if (markManualOverride) manualTableOverrideGbKey = `${ent.id}_${ent.level}`;
		const ownerId = parseInt(ent.player_id, 10);
		if (!ownerId) return;
		const isOwn = Boolean(FH.Player?.ID && ownerId === parseInt(FH.Player.ID, 10));
		const isGold = isGoldTierForLevel(ent.cityentity_id, parseInt(ent.level, 10) || 0, gb.Tier || ent.tier, true, gb.Rankings);
		if (isOwn) {
			FH.Storage.setItem(isGold ? STORAGE_OWN_GOLD_MODE_KEY : STORAGE_OWN_COPPER_MODE_KEY, 'table');
		} else {
			const rel = evaluateOwnerRelation(ownerId);
			if (rel.reason === 'guild' || rel.reason === 'guild_cached' || (rel.allowed && rel.isFavorite)) {
				FH.Storage.setItem(isGold ? STORAGE_GOLD_MODE_KEY : STORAGE_GUILD_COPPER_MODE_KEY, 'table');
			}
		}
	}

	function refreshActiveBoxInPlace() {
		const $body = $('#OwnPartBoxBody');
		if ($body.length === 0) return;
		const ownOrGuild = computeOwnOrGuildData();
		if (!ownOrGuild) return;
		injectStyles();
		if (ownOrGuild.boxMode === 'own') {
			const html = buildOwnGbBoxHtml(ownOrGuild);
			const $ex = $body.find('#pm-own-box');
			if ($ex.length > 0) $ex.replaceWith(html);
			else renderIntoOwnPartBox();
		} else {
			const html = buildGuildGbBoxHtml(ownOrGuild);
			const $ex = $body.find('#pm-guild-box');
			if ($ex.length > 0) $ex.replaceWith(html);
			else renderIntoOwnPartBox();
		}
	}

	function scheduleActiveBoxRefresh(delayMs) {
		if (ownTableSyncTimer) clearTimeout(ownTableSyncTimer);
		ownTableSyncTimer = setTimeout(() => { ownTableSyncTimer = null; refreshActiveBoxInPlace(); }, delayMs || 35);
	}

	function renderIntoOwnPartBox() {
		const $body = $('#OwnPartBoxBody');
		if ($body.length === 0) return;
		$body.find('#pm-snipe-box, #pm-own-box, #pm-guild-box').remove();

		let html = '';
		const ownOrGuild = computeOwnOrGuildData();
		if (ownOrGuild) {
			closeOverviewWindowIfOpen();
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
