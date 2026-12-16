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

	function resolveCityEntityIdByName(gbName) {
		const clean = String(gbName || '').trim();
		if (!clean || !FH.Main?.CityEntities) return '';
		for (const [key, obj] of Object.entries(FH.Main.CityEntities)) {
			if (obj && obj.name === clean) return obj.id || obj.cityentity_id || obj.asset_id || key;
		}
		return '';
	}

	function formatRadarAge(ts) {
		const diffSec = Math.max(0, Math.floor((Date.now() - (ts || 0)) / 1000));
		if (diffSec < 60) return 'pr\u00e1v\u011b te\u010f';
		const mins = Math.floor(diffSec / 60);
		if (mins < 60) return `p\u0159ed ${mins}m`;
		const hrs = Math.floor(mins / 60);
		if (hrs < 24) return `p\u0159ed ${hrs}h`;
		return `p\u0159ed ${Math.floor(hrs / 24)}d`;
	}

	function addClosedGbAlert(info, shouldChime) {
		if (!info || !info.playerId) return false;
		ensureInspectedLoaded();
		const pid = parseInt(info.playerId, 10);
		if (!pid || isFavoritePlayer(pid)) return false;
		const rel = evaluateOwnerRelation(pid);
		if (!rel.allowed || rel.isFavorite) return false;

		const nextLv = parseInt(info.nextLevel, 10) || 0;
		const gbIdent = info.cityEntityId || info.buildingName || 'VB';
		const key = `${pid}_${gbIdent}_${nextLv}`;
		if (closedGbAlerts.some(a => a && a.key === key)) return false;

		closedGbAlerts.unshift({
			key,
			playerId: pid,
			playerName: info.playerName || rel.playerName || `Hr\u00e1\u010d #${pid}`,
			cityEntityId: info.cityEntityId || '',
			buildingName: info.buildingName || resolveBuildingName(info.cityEntityId, ''),
			nextLevel: nextLv,
			ts: Date.now(),
			live: Boolean(info.live)
		});
		saveClosedGbAlerts();
		if (shouldChime) playSnipeChime(false);
		return true;
	}

	function dismissClosedGbAlert(alertKey) {
		ensureInspectedLoaded();
		if (alertKey === 'ALL') closedGbAlerts = [];
		else closedGbAlerts = closedGbAlerts.filter(a => a && a.key !== alertKey);
		saveClosedGbAlerts();
	}

	function clearClosedAlertsForPlayer(playerId) {
		ensureInspectedLoaded();
		const pid = parseInt(playerId, 10);
		if (!pid) return;
		const beforeLen = closedGbAlerts.length;
		closedGbAlerts = closedGbAlerts.filter(a => a && parseInt(a.playerId, 10) !== pid);
		if (closedGbAlerts.length !== beforeLen) saveClosedGbAlerts();
	}

	function handleWsGbLeveledEvent(respData) {
		if (!respData || respData.type !== 'great_building_contribution' || !respData.other_player) return;
		recordPlayerObj(respData.other_player, null, 'ranking');
		const ownerId = parseInt(respData.other_player.player_id, 10);
		if (!ownerId) return;
		const gbName = String(respData.great_building_name || '').trim();
		const cityEntityId = resolveCityEntityIdByName(gbName);
		const newLevel = parseInt(respData.level, 10) || 0;

		ensureInspectedLoaded();
		for (const [k, c] of Object.entries(knownSelfContribs)) {
			if (!k.startsWith(ownerId + '_')) continue;
			const snap = inspectedGbs[k];
			const sameGb = (cityEntityId && (c?.cityEntityId === cityEntityId || snap?.cityEntityId === cityEntityId))
				|| (!cityEntityId && gbName && c?.buildingName === gbName);
			if (sameGb || (!cityEntityId && !gbName && c && newLevel > 0 && c.level < newLevel)) {
				delete knownSelfContribs[k];
			}
		}
		saveKnownSelfContribs();

		const added = addClosedGbAlert({
			playerId: ownerId,
			playerName: respData.other_player.name || '',
			cityEntityId,
			buildingName: gbName || resolveBuildingName(cityEntityId, ''),
			nextLevel: newLevel,
			live: true
		}, true);

		if (added) {
			if ($('#OwnPartBox').length > 0) renderIntoOwnPartBox();
			if ($('#pmSnipeOverviewBox').length > 0) renderOverviewBoxContent(false);
		}
	}

	function syncTownHallContributions(listArr) {
		if (!Array.isArray(listArr)) return;
		ensureInspectedLoaded();
		const prevMap = Object.assign({}, knownSelfContribs);
		const hadPrevSnapshot = Object.keys(prevMap).length > 0;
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

		let addedAnyOffline = false;
		if (hadPrevSnapshot) {
			for (const [key, prev] of Object.entries(prevMap)) {
				if (!prev || typeof prev !== 'object') continue;
				const parts = key.split('_');
				const ownerId = prev.ownerId || parseInt(parts[0], 10);
				if (!ownerId) continue;
				const cur = nextMap[key];
				if (!cur || (typeof prev.level === 'number' && cur.level > prev.level)) {
					const snap = inspectedGbs[key];
					const ceId = cur?.cityEntityId || prev.cityEntityId || snap?.cityEntityId || '';
					const bName = cur?.buildingName || prev.buildingName || resolveBuildingName(ceId, '');
					const nextLv = cur ? cur.level : ((parseInt(prev.level, 10) || 0) + 1);
					if (addClosedGbAlert({ playerId: ownerId, playerName: prev.playerName || '', cityEntityId: ceId, buildingName: bName, nextLevel: nextLv, live: false }, false)) {
						addedAnyOffline = true;
					}
				}
			}
		}

		knownSelfContribs = nextMap;
		saveKnownSelfContribs();
		if (addedAnyOffline) {
			playSnipeChime(false);
			if ($('#pmSnipeOverviewBox').length > 0) renderOverviewBoxContent(false);
		}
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
		const costs = (typeof GreatBuildings !== 'undefined') ? GreatBuildings.Levels?.[cityEntityId]?.FPCosts : null;
		if (Array.isArray(costs)) return costs.length > 200;
		return true;
	}

	function isGoldTierForLevel(cityEntityId, level, tierRaw, isCurrentOpenGb, rankings) {
		const lv = parseInt(level, 10) || 0;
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

		const tStr = String(tierRaw || '').trim().toLowerCase();
		if (tStr.includes('copper')) return false;
		if (tStr.includes('gold')) return true;
		return false;
	}

	function getSlotsCountForGb(cityEntityId, level, isGold, isCurrentOpenGb, rankings) {
		if (isGold) return 7;
		if (Array.isArray(rankings)) {
			for (const entry of rankings) {
				const rk = parseInt(entry?.rank, 10);
				if (rk >= 6 && rk <= 7 && entry?.reward) {
					const sp = parseInt(entry.reward.strategy_point_amount, 10) || 0;
					if (sp > 0 || (Array.isArray(entry.reward.blueprintRewards) && entry.reward.blueprintRewards.length > 0)) {
						return 7;
					}
				}
			}
		}
		if (isCurrentOpenGb && typeof Parts !== 'undefined' && (Parts.MaezenSlots === 5 || Parts.MaezenSlots === 7)) {
			return Parts.MaezenSlots;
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
