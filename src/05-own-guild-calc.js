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
			const tolMult = mode === 'table' ? null : activeMult;
			return { isOwn: true, mode, myMult, activeMult, useTable: mode === 'table', tolMult };
		}
		const rawGuild = FH.Storage.getItem(STORAGE_GOLD_MODE_KEY);
		const mode = (rawGuild === 'table' || rawGuild === '1.2' || rawOwnGoldGuard(rawGuild)) ? rawGuild : 'table';
		const activeMult = mode === '1.2' ? 1.2 : (mode === '1.5' ? 1.5 : myMult);
		return { isOwn: false, mode, myMult, activeMult, useTable: mode === 'table', tolMult: mode === '1.5' ? 1.5 : 1.2 };
	}

	function rawOwnGoldGuard(v) {
		return v === 'mine' || v === '1.5';
	}

	function getOwnCopperModeConfig() {
		const raw = FH.Storage.getItem(STORAGE_OWN_COPPER_MODE_KEY);
		const mode = (raw === 'table' || raw === '1.9' || raw === '1.99' || raw === '2.0') ? raw : '2.0';
		const activeMult = mode === '1.9' ? 1.9 : (mode === '1.99' ? 1.99 : 2.0);
		const tolMult = mode === 'table' ? null : (mode === '1.9' ? 1.9 : 1.99);
		return { isOwn: true, mode, activeMult, useTable: mode === 'table', tolMult };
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
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="table" title="\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB">Tab</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '1.9' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="1.9" title="Pevn\u00fd n\u00e1sobek 1,9\u00d7 (90 %)">1,9</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '1.99' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="1.99" title="Pevn\u00fd n\u00e1sobek 1,99\u00d7 (99 % \u2014 cechovn\u00ed vl\u00e1kno 1.99x)">1,99</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '2.0' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="2.0" title="Pevn\u00fd n\u00e1sobek 2,0\u00d7 (100 %, tolerance od 1,99\u00d7)">2,0</button></span>`;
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
		const partsArcs = (typeof Parts !== 'undefined' && Array.isArray(Parts?.ArcPercents)) ? Parts.ArcPercents : null;

		if ($tbl.length > 0) {
			const stamped = $tbl.attr('data-pm-gb-key') || '';
			if (!stamped || stamped === gbKey) {
				if (!stamped) $tbl.attr('data-pm-gb-key', gbKey);
				$tbl.find('tr').each(function () {
					const $tr = $(this);
					const $cells = $tr.children('td, th');
					if ($cells.length < 3) return;
					const mPlace = /^([1-9])(?:\.|\s|$)/.exec($cells.eq(0).text().trim());
					if (!mPlace) return;
					const p = parseInt(mPlace[1], 10);
					if (Number.isNaN(p) || p < 1 || p > slotsCount) return;

					let $pctIn = $tr.find('input.arc-percent-input');
					if ($pctIn.length === 0) {
						const $allIn = $tr.find('input').filter(function () {
							const t = String(this.type || 'text').toLowerCase();
							const cls = String(this.className || '');
							return t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'submit' && t !== 'hidden' && !cls.includes('ext-part-input');
						});
						if ($allIn.length >= 1) $pctIn = $allIn.eq($allIn.length - 1);
					}

					let pct = NaN;
					let isLockedReadonly = false;
					if ($pctIn.length >= 1) {
						isLockedReadonly = Boolean($pctIn.hasClass('locked') || (typeof $pctIn.prop === 'function' && $pctIn.prop('readonly')));
						if (isLockedReadonly && partsArcs && typeof partsArcs[p - 1] === 'number' && !Number.isNaN(partsArcs[p - 1])) {
							pct = partsArcs[p - 1];
						} else {
							const rawPct = String($pctIn.val() ?? '').trim().replace(/\s+/g, '').replace(',', '.');
							pct = rawPct === '' ? 0 : parseFloat(rawPct);
						}
					} else if (partsArcs && typeof partsArcs[p - 1] === 'number' && !Number.isNaN(partsArcs[p - 1])) {
						pct = partsArcs[p - 1];
					}

					if (!Number.isNaN(pct) && pct >= 0) {
						const bFp = baseRewardsByPlace[p] || 0;
						const depositFp = bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1;
						out[p] = { pct, extraFp: 0, depositFp };
						if (!isLockedReadonly || !cached[p]) cached[p] = { pct, extraFp: 0 };
						foundAny = true;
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
			} else if (partsArcs && partsArcs.length > 0) {
				for (let p = 1; p <= slotsCount; p++) {
					const pct = typeof partsArcs[p - 1] === 'number' ? partsArcs[p - 1] : partsArcs[0];
					if (typeof pct === 'number' && !Number.isNaN(pct) && pct >= 0) {
						const bFp = baseRewardsByPlace[p] || 0;
						out[p] = { pct, extraFp: 0, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1 };
						cached[p] = { pct, extraFp: 0 };
						foundAny = true;
					}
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
				out[p] = { pct, extraFp: 0, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1 };
			}
		}
		return out;
	}

	function readHammerOwnOptions(slotsCount) {
		let lockExisting = true;
		let trustExisting = false;
		const simExts = [];
		try {
			const $lock = $('#OwnPartBox #lockexistingpayments');
			if ($lock.length > 0 && typeof $lock.prop === 'function') lockExisting = Boolean($lock.prop('checked'));
			else if (typeof Parts !== 'undefined' && typeof Parts?.LockExistingPlaces === 'boolean') lockExisting = Parts.LockExistingPlaces;

			const $trust = $('#OwnPartBox #trustexistingpayments');
			if ($trust.length > 0 && typeof $trust.prop === 'function') trustExisting = Boolean($trust.prop('checked'));
			else if (typeof Parts !== 'undefined' && typeof Parts?.TrustExistingPlaces === 'boolean') trustExisting = Parts.TrustExistingPlaces;

			const $tbl = $('#OwnPartBoxBody #OwnPartTable');
			if ($tbl.length > 0 && typeof $tbl.find === 'function') {
				for (let i = 0; i < slotsCount; i++) {
					const $ext = $tbl.find(`input.ext-part-input${i}`);
					if ($ext.length > 0) {
						const v = Math.round(parseFloat(String($ext.val() ?? '').trim().replace(',', '.')) || 0);
						if (v > 0) simExts.push(v);
					}
				}
			} else if (typeof Parts !== 'undefined' && Array.isArray(Parts?.Exts)) {
				for (let i = 0; i < slotsCount; i++) {
					const v = Math.round(parseFloat(Parts.Exts[i]) || 0);
					if (v > 0) simExts.push(v);
				}
			}
		} catch (_) {}
		return { lockExisting, trustExisting, simExts };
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
					keysToTry.push(`${ownerId}_${entityId}_${curLevel}`);
					keysToTry.push(`${ownerId}_${entityId}_${curLevel + 1}`);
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

	function formatOwnSlotRange(slotsArr) {
		if (!Array.isArray(slotsArr) || slotsArr.length === 0) return '';
		const first = slotsArr[0].place;
		const last = slotsArr[slotsArr.length - 1].place;
		if (slotsArr.length === 1) return `P${first}`;
		if (slotsArr.length === 2) return `P${first}+P${last}`;
		let contiguous = true;
		for (let i = 1; i < slotsArr.length; i++) {
			if (slotsArr[i].place !== slotsArr[i - 1].place + 1) { contiguous = false; break; }
		}
		return contiguous ? `P${first}\u2013P${last}` : slotsArr.map(s => `P${s.place}`).join('+');
	}

	function computeOwnGbInsuranceState(activeSlots, extInvestors, targetFp, minAcceptFp, slotPctMap, actualRemaining, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, baseRewardsByPlace, hammerLockedPlaces, hammerOpts) {
		const lockExisting = hammerOpts ? hammerOpts.lockExisting !== false : true;
		const trustExisting = Boolean(hammerOpts && hammerOpts.trustExisting);
		const simExts = (hammerOpts && Array.isArray(hammerOpts.simExts)) ? hammerOpts.simExts : [];

		const maezens = extInvestors.map(x => x.fp);
		let extSumExtra = 0;
		for (const sv of simExts) {
			if (sv > 0) { maezens.push(sv); extSumExtra += sv; }
		}
		maezens.sort((a, b) => b - a);
		const effRemaining = Math.max(0, actualRemaining - extSumExtra);

		if (effRemaining <= 0) {
			return { boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, phase: 'DONE' };
		}

		let rest = effRemaining;
		const steps = [];
		for (let idx = 0; idx < activeSlots.length; idx++) {
			const p = activeSlots[idx];
			const paid = idx < maezens.length ? maezens[idx] : 0;
			const nextPaid = (idx + 1) < maezens.length ? maezens[idx + 1] : 0;
			const baseMin = baseRewardsByPlace ? (baseRewardsByPlace[p] || 0) : 0;
			const manualLock = Boolean(hammerLockedPlaces && hammerLockedPlaces.has(p) && paid > 0 && ((baseMin > 0 && paid >= baseMin) || (baseMin === 0 && paid >= 1)));
			const unbeatablyLocked = paid > 0 && (rest + nextPaid) <= paid;
			const isTaken = paid > 0 && ((minAcceptFp[p] > 0 && paid >= minAcceptFp[p]) || manualLock || unbeatablyLocked);

			if (isTaken) {
				const eigenLock = lockExisting
					? Math.max(0, Math.ceil(rest + (trustExisting ? 0 : nextPaid) - paid))
					: 0;
				rest = Math.max(0, rest - eigenLock);
				steps.push({ place: p, taken: true, paid, eigen: eigenLock });
				continue;
			}

			const want = targetFp[p] || 0;
			let rawEigen = Math.ceil(rest + (trustExisting ? 0 : paid) - (2 * want));
			if (rawEigen < 0) rawEigen = 0;
			const eigen = rawEigen;
			const restAfterEigen = Math.max(0, rest - eigen);

			if (want >= restAfterEigen) {
				const maxNoClose = Math.max(0, restAfterEigen - 1);
				steps.push({
					place: p, taken: false, pct: slotPctMap[p], want,
					deposit: restAfterEigen, maxNoClose: maxNoClose > paid ? maxNoClose : 0,
					eigen, levelsGb: true
				});
				rest = 0;
				break;
			}

			maezens.splice(idx, 0, want);
			rest = restAfterEigen - want;
			steps.push({ place: p, taken: false, pct: slotPctMap[p], want, deposit: want, maxNoClose: want, eigen, levelsGb: false });
		}

		const firstFreeIdx = steps.findIndex(s => !s.taken);
		if (firstFreeIdx < 0) {
			return { boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, phase: 'FINISH_LEVEL', copyFp: effRemaining };
		}

		let preLockNeed = 0;
		for (let i = 0; i < firstFreeIdx; i++) preLockNeed += steps[i].eigen;
		const firstFree = steps[firstFreeIdx];
		const immediateNeed = preLockNeed + firstFree.eigen;

		if (immediateNeed > 0) {
			const securedNowSlots = [];
			if (!firstFree.levelsGb || firstFree.deposit > 0) {
				securedNowSlots.push({
					place: firstFree.place, pct: firstFree.pct,
					deposit: firstFree.levelsGb ? (firstFree.maxNoClose || firstFree.deposit) : firstFree.deposit,
					fullWant: firstFree.want, levelsGb: firstFree.levelsGb
				});
			}
			if (!firstFree.levelsGb) {
				for (let j = firstFreeIdx + 1; j < steps.length; j++) {
					const st = steps[j];
					if (st.eigen > 0) break;
					if (st.taken) continue;
					if (st.levelsGb) break;
					securedNowSlots.push({ place: st.place, pct: st.pct, deposit: st.deposit, fullWant: st.want, levelsGb: false });
				}
			}
			const secureRangeLabel = formatOwnSlotRange(securedNowSlots) || `P${firstFree.place}`;
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'SECURE_NOW', place: firstFree.place, placePct: firstFree.pct,
				expectedDeposit: firstFree.deposit, securedNowSlots, secureRangeLabel,
				hasPreLock: preLockNeed > 0, copyFp: immediateNeed
			};
		}

		if (firstFree.levelsGb) {
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'TIGHT_LEVEL', waitingPlace: firstFree.place, waitingPct: firstFree.pct,
				fullWant: firstFree.want, maxNoClose: firstFree.maxNoClose, remainingFp: effRemaining,
				copyFp: effRemaining
			};
		}

		const waitingSlots = [{ place: firstFree.place, pct: firstFree.pct, deposit: firstFree.deposit }];
		let nextFreeStep = null;
		let nextNeedFp = 0;
		let pendingInterveningLock = 0;

		for (let j = firstFreeIdx + 1; j < steps.length; j++) {
			const st = steps[j];
			if (st.taken) {
				pendingInterveningLock += st.eigen;
				continue;
			}
			const stepNeed = pendingInterveningLock + st.eigen;
			if (stepNeed > 0 || st.levelsGb) {
				if (stepNeed > 0) {
					nextFreeStep = st;
					nextNeedFp = stepNeed;
				}
				break;
			}
			waitingSlots.push({ place: st.place, pct: st.pct, deposit: st.deposit });
		}

		const secLbl = formatOwnSlotRange(waitingSlots);
		if (nextFreeStep && nextNeedFp > 0) {
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'SECURED_NEXT_POS', waitingPlace: firstFree.place, waitingPct: firstFree.pct,
				waitingDeposit: firstFree.deposit, waitingSlots, securedRangeLabel: secLbl,
				nextPlace: nextFreeStep.place, nextPct: nextFreeStep.pct,
				nextExpectedDeposit: nextFreeStep.want, copyFp: nextNeedFp
			};
		}

		const postFinishFp = rest + pendingInterveningLock;
		return {
			boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
			phase: 'SECURED_FINISH', waitingPlace: firstFree.place, waitingPct: firstFree.pct,
			waitingDeposit: firstFree.deposit, waitingSlots, securedRangeLabel: secLbl,
			exactAfterWait: postFinishFp > 0, copyFp: postFinishFp > 0 ? postFinishFp : effRemaining
		};
	}
