// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function isFavoritePlayer(playerId) {
		const pid = parseInt(playerId, 10);
		if (!pid || Number.isNaN(pid) || pid === parseInt(FH.Player?.ID, 10)) return false;
		try {
			if (typeof Parts !== 'undefined' && typeof Parts.IsFavorite === 'function') {
				return Boolean(Parts.IsFavorite(pid));
			}
			const saved = JSON.parse(FH.Storage.getItem('CalculatorFavoritePlayers') || '[]');
			return Array.isArray(saved) && saved.some(x => parseInt(x, 10) === pid);
		} catch (_) {
			return false;
		}
	}

	function resolveBuildingName(cityEntityId, fallbackName) {
		if (fallbackName && typeof fallbackName === 'string' && fallbackName.trim()) return fallbackName.trim();
		return FH.Main?.CityEntities?.[cityEntityId]?.name || cityEntityId || 'VB';
	}

	function syncTownHallContributions(listArr) {
		if (!Array.isArray(listArr)) return;
		ensureInspectedLoaded();
		const nextMap = {};
		const nowTs = Date.now();

		for (const item of listArr) {
			if (!item || typeof item !== 'object') continue;
			if (item.player) recordPlayerObj(item.player, null, 'ranking');
			const ownerId = parseInt(item.player?.player_id, 10);
			const entityId = parseInt(item.entity_id ?? item.entityId, 10);
			const cityEntityId = item.city_entity_id || item.cityentity_id || '';
			const gbName = item.name || resolveBuildingName(cityEntityId, '');
			const level = parseInt(item.level ?? item.current_level, 10) || 0;
			const selfFp = parseInt(item.forge_points ?? item.self_fp, 10) || 0;
			const rankVal = (item.rank !== undefined && item.rank !== null && parseInt(item.rank, 10) > 0) ? parseInt(item.rank, 10) : null;
			const curProg = parseInt(item.current_progress ?? item.invested_forge_points, 10) || 0;
			if (!ownerId || !entityId || selfFp <= 0) continue;
			nextMap[`${ownerId}_${entityId}`] = {
				ownerId, entityId, cityEntityId, buildingName: gbName,
				playerName: item.player?.name || '', level, selfFp, selfPlace: rankVal, seenProgress: curProg, ts: nowTs
			};
		}

		knownSelfContribs = nextMap;
		saveKnownSelfContribs();
	}

	function getSavedMyGoldMult() {
		try {
			const savedRaw = FH.Storage.getItem(STORAGE_MY_GOLD_MULT_KEY);
			if (savedRaw !== null) {
				const parsed = parseFloat(String(savedRaw).replace(',', '.'));
				if (!Number.isNaN(parsed) && parsed > 1) return parsed;
			}
		} catch (_) {}
		return DEFAULT_MY_GOLD_MULT;
	}

	function getMyBoostPct(tier) {
		if (tier === 'gold') {
			let liveGold = NaN;
			try {
				if (typeof Parts !== 'undefined' && typeof Parts.GetContributionBoost === 'function') {
					liveGold = parseFloat(Parts.GetContributionBoost('gold'));
				}
				if ((Number.isNaN(liveGold) || liveGold <= 0) && typeof Boosts !== 'undefined' && Boosts.Sums) {
					liveGold = parseFloat(Boosts.Sums.contribution_boost_gold);
				}
			} catch (_) {}
			if (!Number.isNaN(liveGold) && liveGold > 0) {
				const mult = Math.round((1 + (liveGold / 100)) * 10000) / 10000;
				try { FH.Storage.setItem(STORAGE_MY_GOLD_MULT_KEY, String(mult)); } catch (_) {}
				return liveGold;
			}
			return Math.max(0, Math.round((getSavedMyGoldMult() - 1) * 10000) / 100);
		}
		try {
			if (typeof Parts !== 'undefined' && typeof Parts.GetContributionBoost === 'function') {
				const v = parseFloat(Parts.GetContributionBoost('copper'));
				if (!Number.isNaN(v) && v >= 0) return v;
			}
			if (typeof Boosts !== 'undefined' && Boosts.Sums) {
				const v = parseFloat(Boosts.Sums.contribution_boost);
				if (!Number.isNaN(v) && v >= 0) return v;
			}
		} catch (_) {}
		return parseFloat(FH.Main?.ArkBonus) || 0;
	}

	function canBuildingHaveGoldTier(cityEntityId) {
		if (!cityEntityId) return true;
		const levelsDict = (typeof GreatBuildings !== 'undefined') ? GreatBuildings.Levels : null;
		if (levelsDict && typeof levelsDict === 'object') {
			const costs = levelsDict[cityEntityId]?.FPCosts;
			return Array.isArray(costs) && costs.length > 200;
		}
		return true;
	}

	function isViewingOtherGbLevel(gb, entity) {
		if (!gb || gb.isPreviousLevel) return true;
		if (typeof Parts !== 'undefined' && Parts) {
			if (Parts.IsPreviousLevel) return true;
			if (Parts.IsNextLevel) {
				const inPartsDom = typeof $ === 'function' && $('#OwnPartBoxBody #gbCosts').length > 0;
				const entLv = parseInt(entity?.level, 10);
				const partsLv = parseInt(Parts.Level, 10);
				if (inPartsDom && !Number.isNaN(entLv) && !Number.isNaN(partsLv) && partsLv !== entLv) {
					return true;
				}
			}
		}
		return false;
	}

	function getLiveEntityMaxLevel(entity, isOwnGb) {
		const directMax = parseInt(entity?.max_level, 10) || 0;
		if (isOwnGb && entity?.id !== undefined) {
			const mapMax = parseInt(FH.Main?.CityMapData?.[entity.id]?.max_level, 10) || 0;
			if (mapMax > directMax) return mapMax;
		}
		return directMax;
	}

	function isGoldTierForLevel(cityEntityId, level, tierRaw, isCurrentOpenGb, rankings) {
		const lv = parseInt(level, 10) || 0;
		if (lv <= 100 || !canBuildingHaveGoldTier(cityEntityId)) return false;

		if (Array.isArray(rankings)) {
			let sawGoldBp = false;
			let sawCopperBp = false;
			for (const r of rankings) {
				const bps = r?.reward?.blueprintRewards;
				if (!Array.isArray(bps)) continue;
				for (const bp of bps) {
					const bt = String(bp?.tier?.value || bp?.tier || '').toLowerCase();
					if (bt === 'gold') sawGoldBp = true;
					else if (bt === 'copper') sawCopperBp = true;
				}
			}
			if (sawGoldBp) return true;
			if (sawCopperBp) return false;
		}

		if (isCurrentOpenGb) {
			const $tierWrap = $('#OwnPartBoxBody #gbCosts, #OwnPartBoxBody #gbCalc');
			if ($tierWrap.length > 0) {
				if ($tierWrap.hasClass('gbTier-gold')) return true;
				if ($tierWrap.hasClass('gbTier-copper')) return false;
			}
			try {
				if (typeof Parts !== 'undefined' && typeof Parts.GetShownTier === 'function') {
					return Parts.GetShownTier(0) === 'gold';
				}
			} catch (_) {}
			const curTier = String(FH.Main?.CurrentGB?.Tier || '').trim().toLowerCase();
			if (curTier === 'gold') return true;
			if (curTier === 'copper') return false;
		}

		const tStr = String(tierRaw || '').trim().toLowerCase();
		if (tStr.includes('copper')) return false;
		if (tStr.includes('gold')) return true;
		if (typeof GreatBuildings !== 'undefined' && typeof GreatBuildings.IsGoldTier === 'function' && cityEntityId) {
			return Boolean(GreatBuildings.IsGoldTier(cityEntityId, lv));
		}
		return Boolean(cityEntityId);
	}

	function getSlotsCountForGb(cityEntityId, level, isGold, isCurrentOpenGb, rankings) {
		if (isGold) return 7;
		if (Array.isArray(rankings)) {
			let sawAnyReward = false;
			for (const entry of rankings) {
				const rk = parseInt(entry?.rank, 10);
				if (rk >= 1 && entry?.reward) {
					sawAnyReward = true;
					if (rk >= 6 && rk <= 7) {
						const sp = parseInt(entry.reward.strategy_point_amount, 10) || 0;
						const meds = parseInt(entry.reward.resources?.medals, 10) || 0;
						if (sp > 0 || meds > 0 || (Array.isArray(entry.reward.blueprintRewards) && entry.reward.blueprintRewards.length > 0)) {
							return 7;
						}
					}
				}
			}
			if (sawAnyReward && rankings.some(e => parseInt(e?.rank, 10) === 5 && e?.reward) && !rankings.some(e => parseInt(e?.rank, 10) >= 6 && e?.reward)) {
				return 5;
			}
		}
		if (isCurrentOpenGb && typeof Parts !== 'undefined' && (Parts.MaezenSlots === 5 || Parts.MaezenSlots === 7)) {
			return Parts.MaezenSlots;
		}
		const lv = parseInt(level, 10) || 0;
		if (lv >= 100 && cityEntityId && canBuildingHaveGoldTier(cityEntityId)) {
			return 7;
		}
		return 5;
	}

	function getBaseRewardsForLevel(cityEntityId, level, totalFP, isGold, slotsOverride) {
		const lv = parseInt(level, 10) || 0;
		const slots = slotsOverride || (isGold ? 7 : 5);
		const use7Weights = (slots === 7 || isGold);

		if (typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[lv] !== undefined) {
			const tableCost = GreatBuildings.Levels[cityEntityId].FPCosts[lv];
			const tableUses7 = Boolean(GreatBuildings.IsGoldTier?.(cityEntityId, lv));
			if (tableUses7 === use7Weights && (!totalFP || totalFP === tableCost)) {
				try { return GreatBuildings.GetLevelRewards(cityEntityId, lv); } catch (_) {}
			}
		}

		const effTotal = (totalFP && totalFP > 0)
			? totalFP
			: ((typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[lv]) || 0);
		if (!effTotal || effTotal <= 0) return [];

		const targetLv = lv + 1;
		const share = targetLv < 10 ? 25 : targetLv < 40 ? 30 : targetLv < 70 ? 40 : targetLv <= 100 ? 25
			: targetLv <= 200 ? 15 : targetLv <= 300 ? 10 : targetLv <= 400 ? 7 : 5;
		const weights = use7Weights ? [5040, 2520, 840, 210, 42, 7, 1] : [120, 60, 20, 5, 1];
		const sum = weights.reduce((s, w) => s + w, 0);
		return weights.map(w => { const r = Math.round(effTotal * share / 100 * (w / sum)); return (r === 1 || r === 3) ? r + 1 : r; });
	}
