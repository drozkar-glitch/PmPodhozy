// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	function getWorldCode() {
		return (FH && FH.World) ? FH.World : window.location.hostname.split('.')[0];
	}

	function getWorldGuildStorageKey() { return 'PM_Podhozy_Guild_' + getWorldCode(); }
	function getWorldSocialStorageKey() { return 'PM_Podhozy_Social_' + getWorldCode(); }
	function getInspectedStorageKey() { return 'PM_Podhozy_Inspected_' + getWorldCode(); }
	function getContribsStorageKey() { return 'PM_Podhozy_SelfContribs_' + getWorldCode(); }

	function ensureInspectedLoaded() {
		const w = getWorldCode();
		if (inspectedLoadedWorld === w) return;
		inspectedLoadedWorld = w;
		inspectedGbs = {};
		knownSelfContribs = {};
		try { const p = JSON.parse(FH.Storage.getItem(getInspectedStorageKey()) || 'null'); if (p && typeof p === 'object') inspectedGbs = p; } catch (_) {}
		try { const c = JSON.parse(FH.Storage.getItem(getContribsStorageKey()) || 'null'); if (c && typeof c === 'object') knownSelfContribs = c; } catch (_) {}
	}

	function saveInspectedGbs() {
		try {
			const keys = Object.keys(inspectedGbs);
			if (keys.length > MAX_SAVED_INSPECTED) {
				keys.sort((a, b) => (inspectedGbs[b]?.ts || 0) - (inspectedGbs[a]?.ts || 0));
				const trimmed = {};
				for (let i = 0; i < MAX_SAVED_INSPECTED; i++) trimmed[keys[i]] = inspectedGbs[keys[i]];
				inspectedGbs = trimmed;
			}
			FH.Storage.setItem(getInspectedStorageKey(), JSON.stringify(inspectedGbs));
		} catch (_) {}
	}

	function saveKnownSelfContribs() {
		try { FH.Storage.setItem(getContribsStorageKey(), JSON.stringify(knownSelfContribs)); } catch (_) {}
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
			const level = parseInt(item.level ?? item.current_level, 10) || 0;
			const selfFp = parseInt(item.forge_points ?? item.self_fp, 10) || 0;
			const rankVal = (item.rank !== undefined && item.rank !== null && parseInt(item.rank, 10) > 0) ? parseInt(item.rank, 10) : null;
			const curProg = parseInt(item.current_progress ?? item.invested_forge_points, 10) || 0;
			if (!ownerId || !entityId || selfFp <= 0) continue;
			nextMap[`${ownerId}_${entityId}`] = { level, selfFp, selfPlace: rankVal, seenProgress: curProg, ts: nowTs };
		}
		knownSelfContribs = nextMap;
		saveKnownSelfContribs();
	}

	function loadSavedGuildCache() {
		try {
			const raw = FH.Storage.getItem(getWorldGuildStorageKey());
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (parsed && typeof parsed === 'object') {
				if (typeof parsed.clanId === 'number') myClanId = parsed.clanId;
				if (typeof parsed.clanName === 'string' && parsed.clanName) myClanName = parsed.clanName;
				if (Array.isArray(parsed.memberIds)) {
					for (const id of parsed.memberIds) { const n = parseInt(id, 10); if (n > 0) guildMemberIds.add(n); }
				}
				if (parsed.complete === true && guildMemberIds.size > 0) guildRosterComplete = true;
			}
		} catch (_) {}
	}

	function saveGuildCache() {
		try {
			FH.Storage.setItem(getWorldGuildStorageKey(), JSON.stringify({
				clanId: myClanId, clanName: myClanName, complete: guildRosterComplete, memberIds: Array.from(guildMemberIds)
			}));
		} catch (_) {}
	}

	function loadSavedSocialCache() {
		try {
			const raw = FH.Storage.getItem(getWorldSocialStorageKey());
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== 'object') return;
			if (typeof parsed.clanId === 'number' && parsed.clanId > 0 && !myClanId) myClanId = parsed.clanId;
			if (typeof parsed.clanName === 'string' && parsed.clanName && !myClanName) myClanName = parsed.clanName;
			if (parsed.players && typeof parsed.players === 'object') {
				for (const [k, v] of Object.entries(parsed.players)) {
					const pid = parseInt(k, 10);
					if (!pid || !v || typeof v !== 'object') continue;
					playerMeta.set(pid, { name: v.name || '', isSelf: Boolean(v.isSelf), isNeighbor: Boolean(v.isNeighbor), isFriend: Boolean(v.isFriend), isGuildMember: typeof v.isGuildMember === 'boolean' ? v.isGuildMember : undefined, clanId: typeof v.clanId === 'number' ? v.clanId : null, clanName: v.clanName || '' });
				}
			}
		} catch (_) {}
	}

	function scheduleSaveSocialCache() {
		if (socialSaveTimer) return;
		socialSaveTimer = setTimeout(() => {
			socialSaveTimer = null;
			try {
				const outPlayers = {};
				for (const [pid, meta] of playerMeta.entries()) {
					if (meta.isSelf || meta.isNeighbor || meta.isFriend || meta.isGuildMember !== undefined) outPlayers[pid] = meta;
				}
				FH.Storage.setItem(getWorldSocialStorageKey(), JSON.stringify({ clanId: myClanId, clanName: myClanName, players: outPlayers }));
			} catch (_) {}
		}, 300);
	}

	function syncPlayerFromFHDict(pid) {
		const d = FH.Players?.Dict?.[pid];
		if (!d) return;
		const prev = playerMeta.get(pid) || { name: '', isSelf: false, isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' };
		if (d.PlayerName && !prev.name) prev.name = String(d.PlayerName).trim();
		if (d.IsSelf === true) prev.isSelf = true;
		if (d.IsNeighbor === true) prev.isNeighbor = true;
		if (d.IsFriend === true) prev.isFriend = true;
		if (d.IsGuildMember === true) { prev.isGuildMember = true; guildMemberIds.add(pid); }
		else if (d.IsGuildMember === false && prev.isGuildMember === undefined) prev.isGuildMember = false;
		if (d.ClanId !== undefined && d.ClanId !== null && !Number.isNaN(parseInt(d.ClanId, 10))) prev.clanId = parseInt(d.ClanId, 10);
		if (d.ClanName && !prev.clanName) prev.clanName = String(d.ClanName).trim();
		if ((prev.isSelf || pid === FH.Player?.ID) && prev.clanName && !myClanName) myClanName = prev.clanName;
		playerMeta.set(pid, prev);
	}

	function syncAllFromFHDict() {
		if (FH.Guild?.ID && !myClanId && !Number.isNaN(parseInt(FH.Guild.ID, 10))) myClanId = parseInt(FH.Guild.ID, 10);
		const dict = FH.Players?.Dict;
		if (!dict || typeof dict !== 'object') return;
		for (const k of Object.keys(dict)) { const pid = parseInt(k, 10); if (pid > 0) syncPlayerFromFHDict(pid); }
	}

	function copyFpToClipboard(val) {
		const str = String(val ?? '').replace(/[^\d]/g, '');
		if (!str) return;
		try { if (FH.helper?.str?.copyToClipboardLegacy) { FH.helper.str.copyToClipboardLegacy(str); return; } } catch (_) {}
		try { navigator.clipboard.writeText(str); } catch (_) {}
	}

	function getMyBoostPct(tier) {
		try {
			if (typeof Parts !== 'undefined' && typeof Parts.GetContributionBoost === 'function') {
				const v = parseFloat(Parts.GetContributionBoost(tier)); if (!Number.isNaN(v) && v >= 0) return v;
			}
			if (typeof Boosts !== 'undefined' && Boosts.Sums) {
				const v = parseFloat(tier === 'gold' ? Boosts.Sums.contribution_boost_gold : Boosts.Sums.contribution_boost);
				if (!Number.isNaN(v) && v >= 0) return v;
			}
		} catch (_) {}
		return tier === 'gold' ? 0 : (parseFloat(FH.Main?.ArkBonus) || 0);
	}

	function resolveBuildingName(cityEntityId, fallbackName) {
		if (fallbackName && typeof fallbackName === 'string' && fallbackName.trim()) return fallbackName.trim();
		return FH.Main?.CityEntities?.[cityEntityId]?.name || cityEntityId || 'VB';
	}

	function isGoldTierForLevel(cityEntityId, level, tierRaw) {
		const tStr = String(tierRaw || '').toLowerCase();
		if (tStr.includes('gold') && level >= 100) return true;
		if (typeof GreatBuildings !== 'undefined' && typeof GreatBuildings.IsGoldTier === 'function') {
			return Boolean(GreatBuildings.IsGoldTier(cityEntityId, level));
		}
		return tStr.includes('gold');
	}

	function getBaseRewardsForLevel(cityEntityId, level, totalFP, isGold) {
		if (typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[level] !== undefined) {
			try { return GreatBuildings.GetLevelRewards(cityEntityId, level); } catch (_) {}
		}
		if (!totalFP || totalFP <= 0) return [];
		const targetLv = level + 1;
		const share = targetLv < 10 ? 25 : targetLv < 40 ? 30 : targetLv < 70 ? 40 : targetLv <= 100 ? 25
			: targetLv <= 200 ? 15 : targetLv <= 300 ? 10 : targetLv <= 400 ? 7 : 5;
		const weights = isGold ? [5040, 2520, 840, 210, 42, 7, 1] : [120, 60, 20, 5, 1];
		const sum = weights.reduce((s, w) => s + w, 0);
		return weights.map(w => { const r = Math.round(totalFP * share / 100 * (w / sum)); return (r === 1 || r === 3) ? r + 1 : r; });
	}

	function safeUpdateFHDict(p) {
		if (!p || p.player_id === undefined || !FH.Main || typeof FH.Main.UpdatePlayerDictCore !== 'function') return;
		try {
			const safeCopy = p.clan === null ? Object.assign({}, p, { clan: undefined }) : p;
			FH.Main.UpdatePlayerDictCore(safeCopy);
		} catch (_) {}
	}

	function recordPlayerObj(p, listHint, sourceMode = 'social') {
		if (!p || typeof p !== 'object') return;
		const pid = parseInt(p.player_id ?? p.id, 10);
		if (!pid || Number.isNaN(pid) || pid <= 0) return;

		if (sourceMode === 'social' || sourceMode === 'overview') safeUpdateFHDict(p);

		const prev = playerMeta.get(pid) || { name: '', isSelf: false, isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' };
		if (typeof p.name === 'string' && p.name.trim()) prev.name = p.name.trim();
		if (p.is_self === true || pid === FH.Player?.ID) prev.isSelf = true;

		if (sourceMode === 'social') {
			if (p.is_neighbor === true || listHint === 'neighbor') prev.isNeighbor = true;
			else if (p.is_neighbor === false) prev.isNeighbor = false;
			if (p.is_friend === true || listHint === 'friend') prev.isFriend = true;
			else if (p.is_friend === false) prev.isFriend = false;
			if (p.is_guild_member === true || listHint === 'guild') { prev.isGuildMember = true; guildMemberIds.add(pid); }
			else if (p.is_guild_member === false) { prev.isGuildMember = false; guildMemberIds.delete(pid); }
		} else if (sourceMode === 'overview') {
			if (p.is_neighbor === true) prev.isNeighbor = true;
			if (p.is_friend === true) prev.isFriend = true;
			if (p.is_guild_member === true) { prev.isGuildMember = true; guildMemberIds.add(pid); }
			else if (p.is_guild_member === false && prev.isGuildMember !== true) prev.isGuildMember = false;
		} else {
			if (p.is_neighbor === true) prev.isNeighbor = true;
			if (p.is_friend === true) prev.isFriend = true;
			if (p.is_guild_member === true) { prev.isGuildMember = true; guildMemberIds.add(pid); }
		}

		let cid = null;
		if (p.clan_id !== undefined) cid = (p.clan_id === null || p.clan_id === '') ? 0 : parseInt(p.clan_id, 10);
		else if (p.clan && typeof p.clan === 'object' && p.clan.id !== undefined) cid = (p.clan.id === null || p.clan.id === '') ? 0 : parseInt(p.clan.id, 10);
		else if ('clan' in p && p.clan === null) cid = 0;

		if (cid !== null && !Number.isNaN(cid)) {
			if (sourceMode === 'social') prev.clanId = cid;
			else if (sourceMode === 'overview') { if (cid > 0 || prev.clanId === null) prev.clanId = cid; }
			else if (cid > 0) prev.clanId = cid;
		}

		const cname = (p.clan && typeof p.clan.name === 'string') ? p.clan.name.trim() : (typeof p.clan_name === 'string' ? p.clan_name.trim() : '');
		if (cname) prev.clanName = cname;
		else if (sourceMode === 'social' && prev.clanId === 0) prev.clanName = '';

		if (prev.isSelf && prev.clanName) myClanName = prev.clanName;
		else if (prev.isGuildMember === true && prev.clanName && !myClanName) myClanName = prev.clanName;
		if (prev.isSelf && prev.clanId !== null && prev.clanId > 0 && !myClanId) myClanId = prev.clanId;

		playerMeta.set(pid, prev);
		scheduleSaveSocialCache();
	}

	function extractPlayerArray(raw) {
		if (!raw) return [];
		if (Array.isArray(raw)) return raw;
		if (typeof raw === 'object') {
			if (Array.isArray(raw.friends)) return raw.friends;
			if (Array.isArray(raw.neighbours)) return raw.neighbours;
			if (Array.isArray(raw.neighbors)) return raw.neighbors;
			if (Array.isArray(raw.players)) return raw.players;
			return Object.values(raw).filter(x => x && typeof x === 'object' && (x.player_id !== undefined || x.id !== undefined));
		}
		return [];
	}

	function updateSocialGroupList(rawList, groupType) {
		const arr = extractPlayerArray(rawList);
		if (arr.length === 0) return;
		for (const meta of playerMeta.values()) {
			if (groupType === 'neighbor') meta.isNeighbor = false;
			else if (groupType === 'friend') meta.isFriend = false;
		}
		for (const p of arr) recordPlayerObj(p, groupType, 'social');
		scheduleSaveSocialCache();
	}

	function replaceFullGuildRoster(membersList, clanIdVal, clanNameVal) {
		const arr = extractPlayerArray(membersList);
		if (arr.length === 0) return;
		for (const meta of playerMeta.values()) {
			if (meta.isGuildMember === true && !meta.isSelf) meta.isGuildMember = false;
		}
		guildMemberIds.clear();
		if (FH.Player && FH.Player.ID > 0) guildMemberIds.add(FH.Player.ID);
		if (typeof clanIdVal === 'number' && !Number.isNaN(clanIdVal)) myClanId = clanIdVal;
		if (typeof clanNameVal === 'string' && clanNameVal.trim()) myClanName = clanNameVal.trim();
		for (const m of arr) {
			recordPlayerObj(m, 'guild', 'social');
			const pid = parseInt(m?.player_id ?? m?.id, 10);
			if (pid > 0) guildMemberIds.add(pid);
		}
		guildRosterComplete = true;
		saveGuildCache();
		scheduleSaveSocialCache();
	}

	function evaluateOwnerRelation(ownerId) {
		const pid = parseInt(ownerId, 10);
		if (!pid || pid === FH.Player?.ID) return { allowed: false, reason: 'self' };
		syncPlayerFromFHDict(pid);

		const activeGuildId = parseInt(FH.Guild?.ID, 10) || myClanId || 0;
		const dictEntry = FH.Players?.Dict?.[pid];
		const metaEntry = playerMeta.get(pid);

		if (dictEntry?.IsSelf === true || metaEntry?.isSelf === true) return { allowed: false, reason: 'self' };
		if (dictEntry?.IsGuildMember === true || metaEntry?.isGuildMember === true) return { allowed: false, reason: 'guild' };

		const knownClanId = metaEntry?.clanId ?? (dictEntry?.ClanId !== undefined && dictEntry?.ClanId !== null ? parseInt(dictEntry.ClanId, 10) : null);
		if (activeGuildId > 0 && knownClanId !== null && !Number.isNaN(knownClanId) && knownClanId === activeGuildId) return { allowed: false, reason: 'guild' };

		const knownClanName = String(metaEntry?.clanName || dictEntry?.ClanName || '').trim();
		if (myClanName && knownClanName && knownClanName.toLowerCase() === myClanName.toLowerCase()) return { allowed: false, reason: 'guild' };

		const explicitNotInGuild = (dictEntry?.IsGuildMember === false) || (metaEntry?.isGuildMember === false);
		if (!explicitNotInGuild && guildMemberIds.has(pid)) return { allowed: false, reason: 'guild_cached' };

		const isNeighbor = (dictEntry?.IsNeighbor === true) || (metaEntry?.isNeighbor === true);
		const isFriend = (dictEntry?.IsFriend === true) || (metaEntry?.isFriend === true);
		if (!isNeighbor && !isFriend) return { allowed: false, reason: 'not_neighbor_or_friend' };

		const differentClanNameConfirmed = Boolean(myClanName && knownClanName && knownClanName.toLowerCase() !== myClanName.toLowerCase());
		const differentClanConfirmed = activeGuildId === 0 || explicitNotInGuild ||
			(knownClanId !== null && !Number.isNaN(knownClanId) && knownClanId !== activeGuildId) ||
			differentClanNameConfirmed || ((FH.Players?.GuildUpdated === true || guildRosterComplete) && !guildMemberIds.has(pid));

		if (!differentClanConfirmed) return { allowed: false, reason: 'guild_unverified' };

		const playerName = metaEntry?.name || dictEntry?.PlayerName || `Hr\u00e1\u010d #${pid}`;
		return {
			allowed: true, playerId: pid, playerName, clanName: knownClanName, isNeighbor, isFriend,
			relationLabel: (isNeighbor && isFriend) ? 'Soused \u00b7 P\u0159\u00edtel' : (isNeighbor ? 'Soused' : 'P\u0159\u00edtel')
		};
	}

	function extractMatchingRequestData(postData, methodName) {
		if (!postData) return null;
		if (Array.isArray(postData)) {
			const hit = postData.find(x => x && x.requestMethod === methodName) || postData[0];
			return hit?.requestData || null;
		}
		return typeof postData === 'object' ? (postData.requestData || null) : null;
	}

	function setupNetworkTrackers() {
		loadSavedGuildCache();
		loadSavedSocialCache();
		ensureInspectedLoaded();
		syncAllFromFHDict();

		window.addEventListener('forgehammer#StartUpDone', () => { syncAllFromFHDict(); }, { once: true, passive: true });
		FH.proxy.addHandler('GuildBattlegroundService', 'getBattleground', closeOverviewWindowIfOpen);
		FH.proxy.addHandler('GuildExpeditionService', 'getOverview', closeOverviewWindowIfOpen);
		FH.proxy.addHandler('GuildRaidsService', 'getState', closeOverviewWindowIfOpen);

		FH.proxy.addHandler('StartupService', 'getData', (data) => {
			const resp = data?.responseData;
			if (!resp) return;
			const ud = resp.user_data;
			if (ud) {
				const cid = parseInt(ud.clan_id, 10);
				if (!Number.isNaN(cid)) {
					if (myClanId !== cid && cid !== 0) { guildMemberIds.clear(); guildRosterComplete = false; }
					myClanId = cid;
					if (cid === 0) { guildMemberIds.clear(); guildRosterComplete = true; }
				}
				const cname = ud.clan_name || ud.clan?.name || '';
				if (cname) myClanName = String(cname).trim();
			}
			const sList = extractPlayerArray(resp.socialbar_list);
			if (sList.length > 0) {
				if (sList.every(x => x && (x.is_guild_member === true || x.is_self === true))) {
					replaceFullGuildRoster(sList, myClanId, myClanName);
				} else {
					let addedAnyGuild = false;
					for (const p of sList) {
						recordPlayerObj(p, null, 'social');
						if (p && p.is_guild_member === true) addedAnyGuild = true;
					}
					if (addedAnyGuild) saveGuildCache();
				}
			}
			scheduleSaveSocialCache();
		});

		FH.proxy.addHandler('OtherPlayerService', 'visitPlayer', (data) => {
			const norm = normalizeOverviewFromCityVisit(data?.responseData);
			if (norm) setTimeout(() => handleIncomingOverview(norm, 'visit'), 60);
		});

		FH.proxy.addHandler('OtherPlayerService', 'all', (data) => {
			const method = data?.requestMethod;
			const resp = data?.responseData;
			if (!resp) return;
			if (method === 'getNeighborList') updateSocialGroupList(resp, 'neighbor');
			else if (method === 'getFriendsList') updateSocialGroupList(resp, 'friend');
			else if (method === 'getClanMemberList') replaceFullGuildRoster(resp, FH.Guild?.ID || myClanId, myClanName);
			else if (method === 'getSocialList' && typeof resp === 'object') {
				if (resp.neighbours || resp.neighbors) updateSocialGroupList(resp.neighbours || resp.neighbors, 'neighbor');
				if (resp.friends) updateSocialGroupList(resp.friends, 'friend');
				if (resp.guildMembers) replaceFullGuildRoster(resp.guildMembers, FH.Guild?.ID || myClanId, myClanName);
			}
		});

		FH.proxy.addHandler('FriendService', 'deleteFriend', (data) => {
			const fid = parseInt(data?.responseData, 10);
			if (fid > 0 && playerMeta.has(fid)) { playerMeta.get(fid).isFriend = false; scheduleSaveSocialCache(); }
		});

		FH.proxy.addHandler('ClanService', 'all', (data) => {
			const resp = data?.responseData;
			if (!resp || typeof resp !== 'object') return;
			const cid = parseInt(resp.id ?? resp.clan_id, 10);
			const activeGuildId = parseInt(FH.Guild?.ID, 10) || myClanId || 0;
			if ((data.requestMethod === 'getOwnClanData' || (activeGuildId > 0 && cid === activeGuildId)) && Array.isArray(resp.members)) {
				replaceFullGuildRoster(resp.members, cid, resp.name || myClanName);
			}
		});

		FH.proxy.addHandler('GreatBuildingsService', 'getOtherPlayerOverview', (data, postData) => {
			const reqArgs = extractMatchingRequestData(postData, 'getOtherPlayerOverview');
			const norm = normalizeOverviewFromGbList(data?.responseData, reqArgs?.[0]);
			if (norm) setTimeout(() => handleIncomingOverview(norm, 'overview'), 30);
		});

		FH.proxy.addHandler('GreatBuildingsService', 'all', (data, postData) => {
			const m = data?.requestMethod;
			if (m === 'getContributions' && Array.isArray(data?.responseData)) {
				syncTownHallContributions(data.responseData);
				return;
			}
			let rankings = null;
			if (m === 'getConstruction') rankings = data.responseData?.rankings;
			else if (m === 'getConstructionRanking' || m === 'contributeForgePoints') {
				rankings = Array.isArray(data.responseData) ? data.responseData : data.responseData?.rankings;
			}
			if (Array.isArray(rankings)) {
				for (const r of rankings) { if (r && r.player) recordPlayerObj(r.player, null, 'ranking'); }
			}
			if (m === 'getConstruction' || m === 'contributeForgePoints') {
				const reqArgs = extractMatchingRequestData(postData, m);
				const reqEntityId = parseInt(reqArgs?.[0], 10) || 0;
				const reqOwnerId = parseInt(reqArgs?.[1], 10) || 0;
				if (reqOwnerId) {
					const relCheck = evaluateOwnerRelation(reqOwnerId);
					if (!relCheck.allowed && (relCheck.reason === 'self' || relCheck.reason === 'guild' || relCheck.reason === 'guild_cached')) {
						closeOverviewWindowIfOpen();
					}
				}
				if (Array.isArray(rankings) && reqEntityId > 0 && reqOwnerId > 0) {
					tryDirectGbSnapshotFromNetwork(reqOwnerId, reqEntityId, reqArgs, data.responseData, rankings);
				}
				const syncUi = () => {
					const curEnt = FH.Main?.CurrentGB?.Entity;
					if (curEnt && (!reqEntityId || parseInt(curEnt.id, 10) === reqEntityId)) computeSnipeData(true);
					if ($('#OwnPartBoxBody').length > 0) renderIntoOwnPartBox();
				};
				setTimeout(syncUi, 70);
				setTimeout(syncUi, 240);
			}
		});
	}
