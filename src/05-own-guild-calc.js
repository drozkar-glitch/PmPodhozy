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
		try {
			const savedRaw = FH.Storage.getItem(STORAGE_MY_GOLD_MULT_KEY);
			if (savedRaw !== null) {
				const parsed = parseFloat(String(savedRaw).replace(',', '.'));
				if (!Number.isNaN(parsed) && parsed > 1) return parsed;
			} else {
				FH.Storage.setItem(STORAGE_MY_GOLD_MULT_KEY, String(DEFAULT_MY_GOLD_MULT));
			}
		} catch (_) {}
		return DEFAULT_MY_GOLD_MULT;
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
		const mode = (rawGuild === '1.2' || rawGuild === 'mine' || rawGuild === '1.5') ? rawGuild : 'mine';
		const activeMult = mode === '1.2' ? 1.2 : (mode === '1.5' ? 1.5 : myMult);
		return { isOwn: false, mode, myMult, activeMult, useTable: false, tolMult: 1.2 };
	}

	function getOwnCopperModeConfig() {
		const raw = FH.Storage.getItem(STORAGE_OWN_COPPER_MODE_KEY);
		const mode = raw === 'table' ? 'table' : '2.0';
		return { mode, activeMult: 2.0, useTable: mode === 'table', tolMult: 1.99 };
	}

	function buildGoldSwitchHtml(goldCfg) {
		if (!goldCfg) return '';
		const myLabel = formatMultCz(goldCfg.myMult);
		const scopeAttr = goldCfg.isOwn ? 'own-gold' : 'guild-gold';
		const tabBtn = goldCfg.isOwn
			? `<button type="button" class="pm-gold-mult-btn${goldCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="table" title="\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB">Tab</button>`
			: '';
		return `<span class="pm-gold-switch">` + tabBtn +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === '1.2' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="1.2">1,2</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === 'mine' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="mine" title="M\u016fj zlat\u00fd bonus ze hry (v\u00fdchoz\u00ed z\u00e1loha 1,44)">${myLabel}</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === '1.5' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="1.5">1,5</button></span>`;
	}

	function buildOwnCopperSwitchHtml(copperCfg) {
		if (!copperCfg) return `<span class="pm-rel-badge">2,0&times;</span>`;
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '2.0' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="2.0" title="Pevn\u00fd n\u00e1sobek 2,0\u00d7 (tolerance od 1,99\u00d7)">2,0</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="table" title="\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB">Tab</button></span>`;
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
						const depositFp = bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100))) + extraFp) : 0;
						out[p] = { pct, extraFp, depositFp };
						cached[p] = { pct, extraFp };
						foundAny = true;
					} else if ($cells.length >= 6) {
						const lastTxt = $cells.last().text().trim().replace(/\s+/g, '').replace(',', '.');
						const mPct = /^(\d+(?:\.\d+)?)%?$/.exec(lastTxt);
						if (mPct) {
							const pct = parseFloat(mPct[1]);
							const bFp = baseRewardsByPlace[p] || 0;
							const depositFp = bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 0;
							out[p] = { pct, extraFp: 0, depositFp };
							cached[p] = { pct, extraFp: 0 };
							foundAny = true;
						}
					}
				});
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
				out[p] = { pct, extraFp, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100))) + extraFp) : 0 };
			}
		}
		return out;
	}

	function computeOwnOrGuildData() {
		const gb = FH.Main?.CurrentGB;
		const entity = gb?.Entity;
		const rankings = gb?.Rankings;
		if (!entity || !Array.isArray(rankings)) return null;
		if (gb.isPreviousLevel || Parts?.IsPreviousLevel || Parts?.IsNextLevel) return null;

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (entry && entry.player) recordPlayerObj(entry.player, null, 'ranking');
		}

		const ownerId = parseInt(entity.player_id, 10);
		if (!ownerId || Number.isNaN(ownerId)) return null;

		const isOwnGb = Boolean(FH.Player?.ID && ownerId === parseInt(FH.Player.ID, 10));
		const rel = isOwnGb ? { allowed: false, reason: 'self' } : evaluateOwnerRelation(ownerId);
		const isGuildGb = !isOwnGb && (rel.reason === 'guild' || rel.reason === 'guild_cached');
		if (!isOwnGb && !isGuildGb) return null;

		const curLevel = parseInt(entity.level, 10) || 0;
		const maxLevel = parseInt(entity.max_level, 10) || 0;
		const isGold = isGoldTierForLevel(entity.cityentity_id, curLevel, gb.Tier);
		const goldCfg = isGold ? getGoldMultiplierConfig(isOwnGb) : null;
		const copperCfg = (!isGold && isOwnGb) ? getOwnCopperModeConfig() : null;
		const useOwnTable = Boolean(isOwnGb && ((isGold && goldCfg?.useTable) || (!isGold && copperCfg?.useTable)));
		const targetMult = isGold ? goldCfg.activeMult : 2.0;
		const tolMult = isGold ? 1.2 : 1.99;

		const ownerName = playerMeta.get(ownerId)?.name || FH.Players?.Dict?.[ownerId]?.PlayerName || `Hr\u00e1\u010d #${ownerId}`;

		if (maxLevel > 0 && curLevel >= maxLevel) {
			return { boxMode: isOwnGb ? 'own' : 'guild', lockedLevel: true, ownerId, ownerName, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult };
		}

		const totalFP = parseInt(entity.state?.forge_points_for_level_up, 10) || 0;
		if (totalFP <= 0) return null;

		const slotsCount = isGold ? 7 : 5;
		let investedSum = 0;
		let selfContribution = 0;
		let selfOrderPos = Infinity;
		const extInvestors = [];
		const otherInvestors = [];
		const baseRewardsByPlace = {};

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (!entry) continue;
			const fp = parseInt(entry.forge_points, 10) || 0;
			investedSum += fp;

			const rankNum = (entry.rank !== undefined && entry.rank !== null) ? parseInt(entry.rank, 10) : null;
			if (rankNum !== null && rankNum >= 1 && rankNum <= slotsCount && entry.reward) {
				const spAmt = parseInt(entry.reward.strategy_point_amount, 10);
				baseRewardsByPlace[rankNum] = Number.isNaN(spAmt) ? 0 : roundFpVal(spAmt);
			}

			const pid = entry.player?.player_id !== undefined ? parseInt(entry.player.player_id, 10) : null;
			const isSelfEntry = Boolean(entry.player?.is_self || (pid !== null && pid === FH.Player?.ID));
			const isOwnerEntry = (pid !== null && pid === ownerId);
			const isDeletedEntry = (rankNum === null || rankNum < 0) && !isOwnerEntry && !isSelfEntry;
			if (isOwnerEntry || isDeletedEntry) continue;

			if (fp > 0) extInvestors.push({ fp, orderPos: idx, playerId: pid, isSelf: isSelfEntry });
			if (isSelfEntry) {
				selfContribution += fp;
				if (fp > 0 && idx < selfOrderPos) selfOrderPos = idx;
				continue;
			}
			if (fp > 0) otherInvestors.push({ fp, orderPos: idx, playerId: pid });
		}

		const fallbackRewards = getBaseRewardsForLevel(entity.cityentity_id, curLevel, totalFP, isGold);
		for (let p = 1; p <= slotsCount; p++) {
			if (baseRewardsByPlace[p] === undefined) baseRewardsByPlace[p] = fallbackRewards[p - 1] || 0;
		}

		const gbKey = `${entity.id}_${curLevel}`;
		const tableSlots = useOwnTable ? readOwnPartTableSlots(gbKey, slotsCount, baseRewardsByPlace, targetMult) : null;
		const activeSlots = [];
		const targetFp = {};
		const minAcceptFp = {};
		const slotPctMap = {};

		for (let p = 1; p <= slotsCount; p++) {
			const bFp = baseRewardsByPlace[p] || 0;
			if (tableSlots && tableSlots[p]) {
				targetFp[p] = tableSlots[p].depositFp;
				slotPctMap[p] = tableSlots[p].pct;
				const tolFp = bFp > 0 ? roundFpVal(bFp * tolMult) : 0;
				minAcceptFp[p] = targetFp[p] > 0 ? Math.min(targetFp[p], tolFp) : tolFp;
			} else {
				targetFp[p] = bFp > 0 ? roundFpVal(bFp * targetMult) : 0;
				minAcceptFp[p] = bFp > 0 ? roundFpVal(bFp * tolMult) : 0;
				slotPctMap[p] = Math.round((targetMult - 1) * 10000) / 100;
			}
			if (bFp > 0) activeSlots.push(p);
		}

		extInvestors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		otherInvestors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));

		const actualRemaining = Math.max(0, totalFP - investedSum);

		if (isOwnGb) {
			const slotOccupant = {};
			let invIdx = 0;
			for (const p of activeSlots) {
				if (invIdx < extInvestors.length && minAcceptFp[p] > 0 && extInvestors[invIdx].fp >= minAcceptFp[p]) {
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
				const secureRangeLabel = securedNowSlots.length === 2
					? `P${curSlot}+P${lastSecPlace}`
					: (lastSecPlace > curSlot ? `P${curSlot}\u2013P${lastSecPlace}` : `P${curSlot}`);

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
					const secLbl = waitingSlots.length === 2
						? `P${curSlot}+P${securedUpTo}`
						: (securedUpTo > curSlot ? `P${curSlot}\u2013P${securedUpTo}` : `P${curSlot}`);
					return {
						boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
						phase: 'SECURED_NEXT_POS', waitingPlace: curSlot, waitingPct: slotPctMap[curSlot],
						waitingDeposit: targetFp[curSlot], waitingSlots,
						securedRangeLabel: secLbl,
						nextPlace: candSlot, nextPct: slotPctMap[candSlot], nextExpectedDeposit: targetFp[candSlot], copyFp: candNeed
					};
				}
				securedUpTo = candSlot;
				waitingSlots.push({ place: candSlot, pct: slotPctMap[candSlot], deposit: targetFp[candSlot] });
				simRem = Math.max(0, simRem - targetFp[candSlot]);
				simOccMap[candSlot] = { fp: targetFp[candSlot], simulated: true };
			}

			const secFinishLbl = waitingSlots.length === 2
				? `P${curSlot}+P${securedUpTo}`
				: (securedUpTo > curSlot ? `P${curSlot}\u2013P${securedUpTo}` : `P${curSlot}`);
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'SECURED_FINISH', waitingPlace: curSlot, waitingPct: slotPctMap[curSlot],
				waitingDeposit: targetFp[curSlot], waitingSlots,
				securedRangeLabel: secFinishLbl,
				exactAfterWait: simRem > 0, copyFp: simRem > 0 ? simRem : actualRemaining
			};
		}

		// Cizi VB z meho cechu
		const remainingWithoutSelf = actualRemaining + selfContribution;
		const occupiedByOther = {};
		let otherIdx = 0;
		for (const p of activeSlots) {
			occupiedByOther[p] = (otherIdx < otherInvestors.length && otherInvestors[otherIdx].fp >= minAcceptFp[p])
				? otherInvestors[otherIdx++]
				: null;
		}

		function needToBeatDeposit(comp, X) {
			const cFp = comp ? comp.fp : 0;
			if (cFp > X) return 0;
			if (cFp === X) {
				if (X <= 0) return 0;
				if (X === selfContribution && selfContribution > 0) return (selfOrderPos < (comp ? comp.orderPos : Infinity)) ? 1 : 0;
				return 0;
			}
			return (X + 1) - cFp;
		}

		function checkGuildPlaceSecurity(k, X) {
			if (X <= 0) return { status: 'UNSECURED', missingFp: null };
			if (X >= remainingWithoutSelf) {
				return { status: 'LEVELS_GB', exceedsRemaining: X > remainingWithoutSelf, maxPossibleTopUp: actualRemaining };
			}
			let sumNeed = 0;
			for (let j = 0; j < k; j++) {
				const n = needToBeatDeposit(otherInvestors[j], X);
				if (j === k - 1 && n === 0) return { status: 'UNSECURED', missingFp: null };
				sumNeed += n;
			}
			const remAfter = remainingWithoutSelf - X;
			return remAfter < sumNeed ? { status: 'SECURED', missingFp: 0 } : { status: 'UNSECURED', missingFp: (remAfter - sumNeed) + 1 };
		}

		let myHeldSlot = null;
		if (selfContribution > 0) {
			for (const p of activeSlots) {
				if (!occupiedByOther[p] && selfContribution >= minAcceptFp[p]) { myHeldSlot = p; break; }
			}
		}

		const rows = [];
		for (const p of activeSlots) {
			if (occupiedByOther[p]) continue;
			const baseFp = baseRewardsByPlace[p] || 0;
			const fullTarget = targetFp[p];
			if (selfContribution > 0 && p === myHeldSlot && selfContribution >= fullTarget) {
				rows.push({ place: p, rowType: 'SELF_HELD', baseFp, fullTarget, selfContribution, topUp: 0, sec: checkGuildPlaceSecurity(p, selfContribution) });
			} else if (fullTarget > selfContribution) {
				const topUp = fullTarget - selfContribution;
				rows.push({ place: p, rowType: 'AVAILABLE', baseFp, fullTarget, selfContribution, topUp, isSelfPartial: Boolean(selfContribution > 0 && p === myHeldSlot), sec: checkGuildPlaceSecurity(p, fullTarget) });
			} else {
				rows.push({ place: p, rowType: 'LOWER_FREE', baseFp, fullTarget, myHeldSlot, sec: checkGuildPlaceSecurity(p, fullTarget) });
			}
		}

		return { boxMode: 'guild', lockedLevel: false, ownerId, ownerName, isGold, goldCfg, targetMult, tolMult, selfContribution, actualRemaining, rows };
	}
