// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function roundFpVal(val) {
		return (FH.Main && typeof FH.Main.round === 'function') ? FH.Main.round(val) : Math.round(val);
	}

	function formatMultCz(mult) {
		return String(Math.round(mult * 1000) / 1000).replace('.', ',');
	}

	function formatPctCz(pct) {
		return String(Math.round(pct * 100) / 100).replace('.', ',');
	}

	function getMyGoldMultWithFallback() {
		const livePct = getMyBoostPct('gold');
		if (!Number.isNaN(livePct) && livePct > 0) {
			const liveMult = Math.round((1 + (livePct / 100)) * 10000) / 10000;
			try { FH.Storage.setItem(STORAGE_MY_GOLD_MULT_KEY, String(liveMult)); } catch (_) {}
			return liveMult;
		}
		return getSavedMyGoldMult();
	}

	function getGoldMultiplierConfig(isOwnGb) {
		const myMult = getMyGoldMultWithFallback();
		if (isOwnGb) {
			const rawOwn = FH.Storage.getItem(STORAGE_OWN_GOLD_MODE_KEY);
			const mode = (rawOwn === 'table' || rawOwn === '1.2' || rawOwn === 'mine' || rawOwn === '1.5') ? rawOwn : 'table';
			const activeMult = mode === '1.2' ? 1.2 : (mode === '1.5' ? 1.5 : myMult);
			return { isOwn: true, mode, myMult, activeMult, useTable: mode === 'table', tolMult: 1.2 };
		}
		const rawGuild = FH.Storage.getItem(STORAGE_GOLD_MODE_KEY);
		const mode = (rawGuild === 'table' || rawGuild === '1.2' || rawGuild === 'mine' || rawGuild === '1.5') ? rawGuild : 'table';
		const activeMult = mode === '1.2' ? 1.2 : (mode === '1.5' ? 1.5 : myMult);
		return { isOwn: false, mode, myMult, activeMult, useTable: mode === 'table', tolMult: mode === '1.5' ? 1.5 : 1.2 };
	}

	function getOwnCopperModeConfig() {
		const raw = FH.Storage.getItem(STORAGE_OWN_COPPER_MODE_KEY);
		const mode = raw === 'table' ? 'table' : '2.0';
		return { isOwn: true, mode, activeMult: 2.0, useTable: mode === 'table', tolMult: 1.99 };
	}

	function getGuildCopperModeConfig() {
		const raw = FH.Storage.getItem(STORAGE_GUILD_COPPER_MODE_KEY);
		const mode = raw === '2.0' ? '2.0' : 'table';
		const myPct = getMyBoostPct('copper');
		const myMult = Math.max(1.9, Math.round((1 + ((myPct > 0 ? myPct : 100) / 100)) * 10000) / 10000);
		return { isOwn: false, mode, myMult, activeMult: mode === '2.0' ? 2.0 : myMult, useTable: mode === 'table', tolMult: 1.99 };
	}

	function buildGoldSwitchHtml(goldCfg) {
		if (!goldCfg) return '';
		const myLabel = formatMultCz(goldCfg.myMult);
		const scopeAttr = goldCfg.isOwn ? 'own-gold' : 'guild-gold';
		const tabTitle = goldCfg.isOwn
			? '\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB'
			: 'Podle vl\u00e1kna v tabulce Hammeru: ve vl\u00e1kn\u011b 1,2 d\u00e1v\u00e1\u0161 sv\u016fj pln\u00fd bonus (ochrana ostatn\u00edch 1,2\u00d7), ve vl\u00e1kn\u011b 1,5 d\u00e1v\u00e1\u0161 1,5\u00d7';
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="table" title="${tabTitle}">Tab</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === '1.2' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="1.2">1,2</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === 'mine' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="mine" title="M\u016fj zlat\u00fd bonus ze hry">${myLabel}</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === '1.5' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="1.5">1,5</button></span>`;
	}

	function buildOwnCopperSwitchHtml(copperCfg) {
		if (!copperCfg) return `<span class="pm-rel-badge">2,0&times;</span>`;
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '2.0' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="2.0" title="Pevn\u00fd n\u00e1sobek 2,0\u00d7 (tolerance od 1,99\u00d7)">2,0</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="table" title="\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB">Tab</button></span>`;
	}

	function buildGuildCopperSwitchHtml(copperCfg) {
		if (!copperCfg) return '';
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="guild-copper" data-gold-mode="table" title="Podle tabulky Hammeru (d\u00e1v\u00e1\u0161 sv\u016fj pln\u00fd Arc, pozice ostatn\u00edch chr\u00e1n\u011bny od 1,99\u00d7 / Tab)">Tab</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '2.0' ? ' active' : ''}" data-pm-scope="guild-copper" data-gold-mode="2.0" title="Pevn\u00fd n\u00e1sobek 2,0\u00d7 (ochrana ostatn\u00edch od 1,99\u00d7)">2,0</button></span>`;
	}

	function readOwnPartTableSlots(gbKey, slotsCount, baseRewardsByPlace, fallbackMult) {
		const $tbl = $('#OwnPartBoxBody #OwnPartTable');
		const cached = Object.assign({}, ownTablePctCache[gbKey] || {});
		const out = {};
		let foundAny = false;

		if ($tbl.length > 0) {
			const stamped = $tbl.attr('data-pm-gb-key') || '';
			if (!stamped || stamped === gbKey) {
				if (!stamped) $tbl.attr('data-pm-gb-key', gbKey);
				$tbl.find('tr').each(function () {
					const $tr = $(this);
					const $cells = $tr.children('td, th');
					if ($cells.length < 4) return;
					const mPlace = /^([1-9])(?:\.|\s|$)/.exec($cells.eq(0).text().trim());
					if (!mPlace) return;
					const p = parseInt(mPlace[1], 10);
					if (Number.isNaN(p) || p < 1 || p > slotsCount) return;

					const $inputs = $tr.find('input').filter(function () {
						const t = String(this.type || 'text').toLowerCase();
						return t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'submit' && t !== 'hidden';
					});

					if ($inputs.length >= 1) {
						const rawPct = String($inputs.eq($inputs.length - 1).val() ?? '').trim().replace(/\s+/g, '').replace(',', '.');
						let pct = rawPct === '' ? 0 : parseFloat(rawPct);
						if (Number.isNaN(pct) || pct < 0) pct = 0;

						let extraFp = 0;
						if ($inputs.length >= 2) {
							const rawEx = String($inputs.eq($inputs.length - 2).val() ?? '').trim().replace(/\s+/g, '').replace(',', '.');
							const parsedEx = rawEx === '' ? 0 : Math.round(parseFloat(rawEx));
							if (!Number.isNaN(parsedEx)) extraFp = parsedEx;
						}

						const bFp = baseRewardsByPlace[p] || 0;
						const depositFp = bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100))) + extraFp) : (1 + extraFp);
						out[p] = { pct, extraFp, depositFp };
						cached[p] = { pct, extraFp };
						foundAny = true;
					} else if ($cells.length >= 6) {
						const lastTxt = $cells.last().text().trim().replace(/\s+/g, '').replace(',', '.');
						const mPct = /^(\d+(?:\.\d+)?)%?$/.exec(lastTxt);
						if (mPct) {
							const pct = parseFloat(mPct[1]);
							const bFp = baseRewardsByPlace[p] || 0;
							const depositFp = bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1;
							out[p] = { pct, extraFp: 0, depositFp };
							cached[p] = { pct, extraFp: 0 };
							foundAny = true;
						}
					}
				});
			}
		} else {
			const $cf = $('#OwnPartBoxBody #costFactor');
			if ($cf.length > 0) {
				const cfPct = parseFloat(String($cf.val() ?? '').trim().replace(/\s+/g, '').replace(',', '.'));
				if (!Number.isNaN(cfPct) && cfPct >= 0) {
					for (let p = 1; p <= slotsCount; p++) {
						const bFp = baseRewardsByPlace[p] || 0;
						out[p] = { pct: cfPct, extraFp: 0, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (cfPct / 100)))) : 1 };
						cached[p] = { pct: cfPct, extraFp: 0 };
					}
					foundAny = true;
				}
			}
		}

		if (foundAny) {
			if (Object.keys(ownTablePctCache).length > 40) ownTablePctCache = {};
			ownTablePctCache[gbKey] = cached;
		}

		const defPct = Math.round((fallbackMult - 1) * 10000) / 100;
		for (let p = 1; p <= slotsCount; p++) {
			if (!out[p]) {
				const bFp = baseRewardsByPlace[p] || 0;
				const c = cached[p];
				const pct = c ? c.pct : defPct;
				const extraFp = c ? (c.extraFp || 0) : 0;
				out[p] = { pct, extraFp, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100))) + extraFp) : (1 + extraFp) };
			}
		}
		return out;
	}

	function getHammerLockedPlacesSet(ownerId, entityId, curLevel) {
		const out = new Set();
		try {
			if (typeof Parts !== 'undefined' && Parts && Parts.LockedMaezens) {
				const keysToTry = [];
				if (typeof Parts.GetLockKey === 'function') {
					const lk = Parts.GetLockKey();
					if (lk) keysToTry.push(lk);
				}
				if (ownerId && entityId) {
					keysToTry.push(`${ownerId}_${entityId}_${curLevel + 1}`);
					keysToTry.push(`${ownerId}_${entityId}_${curLevel}`);
				}
				for (const k of keysToTry) {
					const arr = Parts.LockedMaezens[k];
					if (Array.isArray(arr)) {
						for (const idx of arr) {
							const p = parseInt(idx, 10) + 1;
							if (!Number.isNaN(p) && p >= 1 && p <= 9) out.add(p);
						}
						break;
					}
				}
			}
		} catch (_) {}
		const $tbl = $('#OwnPartBoxBody #OwnPartTable');
		if ($tbl.length > 0 && typeof $tbl.find === 'function') {
			const $locked = $tbl.find('td.lockedPlace');
			if ($locked && typeof $locked.each === 'function') {
				$locked.each(function () {
					const m = /^([1-9])(?:\.|\s|$)/.exec($(this).text().trim());
					if (m) out.add(parseInt(m[1], 10));
				});
			}
		}
		return out;
	}

	function computeOwnGbInsuranceState(activeSlots, extInvestors, targetFp, minAcceptFp, slotPctMap, actualRemaining, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, baseRewardsByPlace, hammerLockedPlaces) {
		const slotOccupant = {};
		let invIdx = 0;
		for (const p of activeSlots) {
			const candInv = invIdx < extInvestors.length ? extInvestors[invIdx] : null;
			const baseMin = baseRewardsByPlace ? (baseRewardsByPlace[p] || 0) : 0;
			const manualLock = Boolean(hammerLockedPlaces && hammerLockedPlaces.has(p) && candInv && baseMin > 0 && candInv.fp >= baseMin);
			if (candInv && ((minAcceptFp[p] > 0 && candInv.fp >= minAcceptFp[p]) || manualLock)) {
				slotOccupant[p] = extInvestors[invIdx++];
			} else {
				slotOccupant[p] = null;
			}
		}
		const freeSlots = activeSlots.filter(p => !slotOccupant[p]);

		function calcOwnerAddForSlot(simRem, occMap, slotK) {
			const targetD = targetFp[slotK] || 0;
			if (targetD <= 0) return 0;
			const occAboveFps = [];
			const usedInvestors = new Set();
			for (const p of activeSlots) {
				if (p < slotK && occMap[p]) {
					occAboveFps.push(occMap[p].fp);
					if (!occMap[p].simulated) usedInvestors.add(occMap[p]);
				}
			}
			occAboveFps.sort((a, b) => b - a);
			let highestBelowFp = 0;
			for (const inv of extInvestors) {
				if (!usedInvestors.has(inv) && inv.fp > highestBelowFp) highestBelowFp = inv.fp;
			}
			let maxR = (2 * targetD) - highestBelowFp;
			for (let j = 0; j < occAboveFps.length; j++) {
				const chall = (j + 1 < occAboveFps.length) ? occAboveFps[j + 1] : highestBelowFp;
				maxR = Math.min(maxR, occAboveFps[j] - chall);
			}
			return Math.max(0, simRem - Math.max(targetD, maxR));
		}

		if (actualRemaining <= 0) return { boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, phase: 'DONE' };
		if (freeSlots.length === 0) return { boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, phase: 'FINISH_LEVEL', copyFp: actualRemaining };

		const curSlot = freeSlots[0];
		const needNow = calcOwnerAddForSlot(actualRemaining, slotOccupant, curSlot);

		if (needNow > 0) {
			const securedNowSlots = [{ place: curSlot, pct: slotPctMap[curSlot], deposit: targetFp[curSlot] }];
			let simRemAfter = Math.max(0, actualRemaining - needNow - targetFp[curSlot]);
			const simOccAfter = Object.assign({}, slotOccupant);
			simOccAfter[curSlot] = { fp: targetFp[curSlot], simulated: true };

			for (let i = 1; i < freeSlots.length; i++) {
				const sNext = freeSlots[i];
				if (calcOwnerAddForSlot(simRemAfter, simOccAfter, sNext) > 0) break;
				securedNowSlots.push({ place: sNext, pct: slotPctMap[sNext], deposit: targetFp[sNext] });
				simRemAfter = Math.max(0, simRemAfter - targetFp[sNext]);
				simOccAfter[sNext] = { fp: targetFp[sNext], simulated: true };
			}
			const lastSecPlace = securedNowSlots[securedNowSlots.length - 1].place;
			const secureRangeLabel = securedNowSlots.length === 2 ? `P${curSlot}+P${lastSecPlace}` : (lastSecPlace > curSlot ? `P${curSlot}\u2013P${lastSecPlace}` : `P${curSlot}`);
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'SECURE_NOW', place: curSlot, placePct: slotPctMap[curSlot],
				expectedDeposit: targetFp[curSlot], securedNowSlots, secureRangeLabel, copyFp: needNow
			};
		}

		const waitingSlots = [{ place: curSlot, pct: slotPctMap[curSlot], deposit: targetFp[curSlot] }];
		let simRem = Math.max(0, actualRemaining - targetFp[curSlot]);
		const simOccMap = Object.assign({}, slotOccupant);
		simOccMap[curSlot] = { fp: targetFp[curSlot], simulated: true };
		let securedUpTo = curSlot;

		for (let i = 1; i < freeSlots.length; i++) {
			const candSlot = freeSlots[i];
			const candNeed = calcOwnerAddForSlot(simRem, simOccMap, candSlot);
			if (candNeed > 0) {
				const secLbl = waitingSlots.length === 2 ? `P${curSlot}+P${securedUpTo}` : (securedUpTo > curSlot ? `P${curSlot}\u2013P${securedUpTo}` : `P${curSlot}`);
				return {
					boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
					phase: 'SECURED_NEXT_POS', waitingPlace: curSlot, waitingPct: slotPctMap[curSlot],
					waitingDeposit: targetFp[curSlot], waitingSlots, securedRangeLabel: secLbl,
					nextPlace: candSlot, nextPct: slotPctMap[candSlot], nextExpectedDeposit: targetFp[candSlot], copyFp: candNeed
				};
			}
			securedUpTo = candSlot;
			waitingSlots.push({ place: candSlot, pct: slotPctMap[candSlot], deposit: targetFp[candSlot] });
			simRem = Math.max(0, simRem - targetFp[candSlot]);
			simOccMap[candSlot] = { fp: targetFp[candSlot], simulated: true };
		}

		const secFinishLbl = waitingSlots.length === 2 ? `P${curSlot}+P${securedUpTo}` : (securedUpTo > curSlot ? `P${curSlot}\u2013P${securedUpTo}` : `P${curSlot}`);
		return {
			boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
			phase: 'SECURED_FINISH', waitingPlace: curSlot, waitingPct: slotPctMap[curSlot],
			waitingDeposit: targetFp[curSlot], waitingSlots, securedRangeLabel: secFinishLbl,
			exactAfterWait: simRem > 0, copyFp: simRem > 0 ? simRem : actualRemaining
		};
	}
