// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	const RESERVED_GB_SHORT_TOKENS = new Set([
		'bv', 'fp', 'xp', 'vb', 'ok', 'jj', 'nn', 'ne', 'jo', 'pls', 'plz',
		'dik', 'diky', 'thx', 'vse', 'all', 'full', 'od', 'do', 'za', 'na', 'po', 've', 'ze'
	]);

	const EXTRA_GB_NICKNAMES = [
		{ match: 'casska', short: ['ck'], words: ['cask', 'cassk', 'katedral'] },
		{ match: 'letajici ostrov', short: ['lo'], words: ['ostrov'] },
		{ match: 'arkticka oranzerie', short: ['ao'], words: ['oranz'] },
		{ match: 'castel del monte', short: ['cdm'], words: ['castel', 'kastel', 'monte'] },
		{ match: 'socha dia', short: ['sd'], words: ['diov', 'zeus', 'dia'] },
		{ match: 'alcatraz', short: [], words: ['alca', 'alka', 'alcatraz'] },
		{ match: 'terakotova armada', short: ['ta'], words: ['terakot', 'tera'] },
		{ match: 'hrad himeji', short: ['hh'], words: ['himeji', 'himej'] },
		{ match: 'modra galaxie', short: ['mg'], words: ['galax'] },
		{ match: 'vesmirny transporter', short: ['vt'], words: ['transport', 'transp'] },
		{ match: 'chram relikvii', short: ['cr', 'chr'], words: ['relikv'] },
		{ match: 'chram vasila', short: ['chvb', 'cvb'], words: ['vasil'] },
		{ match: 'mys canaveral', short: ['mc'], words: ['canaveral', 'mys'] },
		{ match: 'alexandrijsky majak', short: ['am'], words: ['majak', 'alexandr'] },
		{ match: 'hagia sophia', short: ['hs'], words: ['hagi', 'sophi'] },
		{ match: 'babylonska vez', short: [], words: ['babylon', 'babyl'] },
		{ match: 'destny prales', short: ['dp'], words: ['prales'] },
		{ match: 'semenna banka', short: ['sb'], words: ['semenn', 'semenk'] },
		{ match: 'projekt virgo', short: ['pv'], words: ['virgo'] },
		{ match: 'hvezdny pozorovatel', short: ['hp'], words: ['pozorovatel'] },
		{ match: 'jadro umele inteligence', short: ['jui', 'ai'], words: ['jadro'] },
		{ match: 'pegas', short: [], words: ['pegas'] },
		{ match: 'hydra', short: [], words: ['hydr'] },
		{ match: 'kentaur', short: [], words: ['kentaur'] },
		{ match: 'sifon roztristeneho', short: ['sro'], words: ['sifon'] },
		{ match: 'katalyzator', short: [], words: ['katalyz', 'katal'] },
		{ match: 'valecna lod', short: ['vl'], words: ['valecn'] }
	];

	function extractGbAttachmentInfo(msg) {
		const att = msg?.attachment;
		if (!att || typeof att !== 'object') return null;
		const attType = String(att.type?.value ?? att.type ?? '').trim().toLowerCase();
		const cityEntityId = String(att.cityEntityId || att.city_entity_id || '').trim();
		if (attType !== 'great_building' && !(cityEntityId && attType.includes('building'))) return null;
		const ownerId = parseInt(att.player?.player_id ?? att.player_id ?? att.playerId ?? att.ownerId, 10) || msg.senderId || 0;
		const entityId = parseInt(att.cityMapEntityId ?? att.entityId ?? att.entity_id, 10) || 0;
		const rawLv = att.level;
		const level = (rawLv !== undefined && rawLv !== null && rawLv !== '' && !Number.isNaN(parseInt(rawLv, 10)))
			? parseInt(rawLv, 10)
			: null;
		const rawName = String(att.name || att.buildingName || '').trim();
		return { ownerId, entityId, cityEntityId, level, rawName };
	}

	function isMatchingGbAttachment(msg, ownerId, entityIdNum, cityEntityIdStr, curLevel, allowNextLevel) {
		const info = extractGbAttachmentInfo(msg);
		if (!info || info.ownerId !== ownerId) return false;
		const sameBuilding = (info.cityEntityId && cityEntityIdStr)
			? (info.cityEntityId === cityEntityIdStr)
			: Boolean(info.entityId > 0 && entityIdNum > 0 && info.entityId === entityIdNum);
		if (!sameBuilding) return false;
		if (info.level !== null && curLevel > 0) {
			if (info.level === curLevel) return true;
			if (allowNextLevel && info.level === curLevel + 1) return true;
			return false;
		}
		return true;
	}

	function stemCzechGbWord(w) {
		if (w.length < 6) return w;
		const stemmed = w.replace(/(?:ova|ovy|ove|eho|emu|nim|ami|ech|ou|ka|ky|ku|ce|ci|ie|ii|a|e|i|o|u|y)$/, '');
		return stemmed.length >= 4 ? stemmed : w;
	}

	function buildGbAliasProfile(cityEntityId, fallbackName) {
		const fullName = resolveBuildingName(cityEntityId, fallbackName || '');
		const normFull = normChatMatchText(fullName);
		const shortSet = new Set();
		const wordSet = new Set();

		const words = normFull.split(/[^a-z0-9]+/).filter(Boolean);
		if (words.length === 1 && words[0].length === 3 && !RESERVED_GB_SHORT_TOKENS.has(words[0])) {
			shortSet.add(words[0]);
			if (words[0] === 'arc') shortSet.add('ark');
		}
		if (words.length >= 2) {
			let initBasic = '';
			let initCh = '';
			for (const w of words) {
				if (w === 'del' || w === 'of' || w === 'the') continue;
				initBasic += w[0];
				initCh += w.startsWith('ch') ? 'ch' : w[0];
			}
			if (initBasic.length >= 2 && initBasic.length <= 5 && !RESERVED_GB_SHORT_TOKENS.has(initBasic)) shortSet.add(initBasic);
			if (initCh.length >= 2 && initCh.length <= 5 && !RESERVED_GB_SHORT_TOKENS.has(initCh)) shortSet.add(initCh);
		}

		for (const w of words) {
			if (w.length >= 4 && !RESERVED_GB_SHORT_TOKENS.has(w)) {
				wordSet.add(w);
				wordSet.add(stemCzechGbWord(w));
			}
		}

		for (const rule of EXTRA_GB_NICKNAMES) {
			if (normFull.includes(rule.match)) {
				for (const s of rule.short) if (!RESERVED_GB_SHORT_TOKENS.has(s)) shortSet.add(s);
				for (const kw of rule.words) wordSet.add(kw);
			}
		}

		return {
			fullName,
			normFull,
			typeKey: cityEntityId || normFull,
			shorts: Array.from(shortSet),
			words: Array.from(wordSet).sort((a, b) => b.length - a.length)
		};
	}

	function findProfileSpansInText(normText, profile) {
		const spans = [];
		for (const kw of profile.words) {
			const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			const re = new RegExp(`(?:^|[^a-z])(${esc}[a-z]*)`, 'g');
			let m;
			while ((m = re.exec(normText)) !== null) {
				const wordStart = m.index + (m[0].length - m[1].length);
				spans.push({ start: wordStart, end: wordStart + m[1].length, token: m[1] });
			}
		}
		for (const sh of profile.shorts) {
			const esc = sh.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			const re = new RegExp(`(?:^|[^a-z])(${esc})(?=$|[^a-z])`, 'g');
			let m;
			while ((m = re.exec(normText)) !== null) {
				const shStart = m.index + (m[0].length - m[1].length);
				const overlaps = spans.some(sp => shStart < sp.end && (shStart + m[1].length) > sp.start);
				if (!overlaps) spans.push({ start: shStart, end: shStart + m[1].length, token: m[1] });
			}
		}
		spans.sort((a, b) => a.start - b.start);
		return spans;
	}

	function extractClauseForTargetGb(rawText, targetItem, batchItems) {
		const normText = normChatMatchText(rawText);
		if (!normText) return { scope: 'none', text: '' };
		if (!Array.isArray(batchItems) || batchItems.length <= 1) {
			return { scope: 'batch', text: rawText };
		}

		const distinctProfiles = new Map();
		for (const item of batchItems) {
			if (item?.profile && !distinctProfiles.has(item.profile.typeKey)) {
				distinctProfiles.set(item.profile.typeKey, item.profile);
			}
		}

		const hitsByType = new Map();
		for (const [tKey, prof] of distinctProfiles.entries()) {
			const sp = findProfileSpansInText(normText, prof);
			if (sp.length > 0) hitsByType.set(tKey, sp);
		}
		if (hitsByType.size === 0) {
			return { scope: 'batch', text: rawText };
		}

		const targetKey = targetItem.profile.typeKey;
		if (!hitsByType.has(targetKey)) {
			return { scope: 'other', text: null };
		}

		const stripSpans = (str, spList) => {
			let out = str;
			for (const sp of spList.slice().sort((a, b) => b.start - a.start)) {
				out = out.slice(0, sp.start) + ' ' + out.slice(sp.end);
			}
			return out.trim();
		};

		if (hitsByType.size === 1) {
			return { scope: 'direct', text: stripSpans(normText, hitsByType.get(targetKey)) };
		}

		const segments = normText.split(/[,;/|\n]+/);
		if (segments.length > 1) {
			const matchingSegs = [];
			for (const seg of segments) {
				const tSpans = findProfileSpansInText(seg, targetItem.profile);
				if (tSpans.length > 0) matchingSegs.push(stripSpans(seg, tSpans));
			}
			if (matchingSegs.length > 0) {
				return { scope: 'direct', text: matchingSegs.join(' ') };
			}
		}

		const allSpans = [];
		for (const [tKey, spList] of hitsByType.entries()) {
			for (const sp of spList) allSpans.push({ typeKey: tKey, start: sp.start, end: sp.end });
		}
		allSpans.sort((a, b) => a.start - b.start);
		const prefixBeforeFirst = normText.slice(0, allSpans[0].start);
		const numbersBeforeAlias = /\d/.test(prefixBeforeFirst) && !/\d/.test(normText.slice(allSpans[allSpans.length - 1].end));

		const pieces = [];
		for (let i = 0; i < allSpans.length; i++) {
			if (allSpans[i].typeKey !== targetKey) continue;
			const segStart = numbersBeforeAlias ? (i > 0 ? allSpans[i - 1].end : 0) : allSpans[i].end;
			const segEnd = numbersBeforeAlias ? allSpans[i].start : ((i + 1) < allSpans.length ? allSpans[i + 1].start : normText.length);
			pieces.push(normText.slice(segStart, segEnd));
		}
		return { scope: 'direct', text: pieces.join(' ').trim() };
	}

	function findOwnerAttachmentBatch(msgs, anchorIdx, ownerId) {
		const makeItem = (idx) => {
			const info = extractGbAttachmentInfo(msgs[idx]);
			if (!info || info.ownerId !== ownerId) return null;
			return {
				msgIdx: idx,
				ownerId: info.ownerId,
				entityId: info.entityId,
				cityEntityId: info.cityEntityId,
				level: info.level,
				profile: buildGbAliasProfile(info.cityEntityId, info.rawName)
			};
		};

		const centerItem = makeItem(anchorIdx);
		if (!centerItem) return { items: [], targetBatchPos: 0, startMsgIdx: anchorIdx, endMsgIdx: anchorIdx };

		const before = [];
		let gap = 0;
		for (let i = anchorIdx - 1; i >= 0 && before.length < 11; i--) {
			const info = extractGbAttachmentInfo(msgs[i]);
			if (info) {
				if (info.ownerId !== ownerId) break;
				before.push(makeItem(i));
				gap = 0;
				continue;
			}
			gap++;
			if (gap > 2) break;
		}
		before.reverse();

		const after = [];
		gap = 0;
		for (let i = anchorIdx + 1; i < msgs.length && (before.length + 1 + after.length) < 12; i++) {
			const info = extractGbAttachmentInfo(msgs[i]);
			if (info) {
				if (info.ownerId !== ownerId) break;
				after.push(makeItem(i));
				gap = 0;
				continue;
			}
			gap++;
			if (gap > 2) break;
		}

		const items = [...before, centerItem, ...after];
		const targetBatchPos = before.length;
		return {
			items,
			targetBatchPos,
			startMsgIdx: items[0].msgIdx,
			endMsgIdx: items[items.length - 1].msgIdx
		};
	}

	function didSelfAlreadyHoldInOtherBatchGb(ownerId, batchItem, place) {
		try {
			ensureInspectedLoaded();
			for (const rec of Object.values(knownSelfContribs || {})) {
				if (!rec || parseInt(rec.ownerId, 10) !== ownerId) continue;
				if (parseInt(rec.selfPlace, 10) !== place) continue;
				const sameEntity = batchItem.entityId > 0 && parseInt(rec.entityId, 10) === batchItem.entityId;
				const sameCityType = batchItem.cityEntityId && rec.cityEntityId === batchItem.cityEntityId &&
					(batchItem.level === null || rec.level === batchItem.level);
				if (sameEntity || sameCityType) return true;
			}
			for (const [k, snap] of Object.entries(inspectedGbs || {})) {
				if (!snap || !k.startsWith(`${ownerId}_`)) continue;
				if (parseInt(snap.selfPlace, 10) !== place || !(snap.selfFp > 0)) continue;
				const snapEntId = parseInt(k.split('_')[1], 10) || 0;
				const sameEntity = batchItem.entityId > 0 && snapEntId === batchItem.entityId;
				const sameCityType = batchItem.cityEntityId && snap.cityEntityId === batchItem.cityEntityId &&
					(batchItem.level === null || snap.level === batchItem.level);
				if (sameEntity || sameCityType) return true;
			}
		} catch (_) {}
		return false;
	}

	function resolvePoolClaimsForTargetBatchGb(batch, slotsCount, directByBatchPos, poolTokensByPlace, liveState, myId) {
		const batchSize = batch.items.length;
		const targetPos = batch.targetBatchPos;
		const ownerId = batch.items[targetPos]?.ownerId || 0;
		const targetDirectMap = directByBatchPos[targetPos] || new Map();
		const outBySender = new Map(targetDirectMap);

		for (let p = 1; p <= slotsCount; p++) {
			const tokens = (poolTokensByPlace.get(p) || []).slice();
			if (tokens.length === 0) continue;

			const gbAssigned = new Array(batchSize).fill(null);
			for (let k = 0; k < batchSize; k++) {
				for (const dc of (directByBatchPos[k] || new Map()).values()) {
					if (dc.place === p) {
						gbAssigned[k] = { playerId: dc.playerId, direct: true };
						break;
					}
				}
			}
			if (gbAssigned[targetPos]) continue;

			const usedTokenIdx = new Set();

			const liveHolderPid = liveState?.holderByPlace?.get(p) || 0;
			if (liveHolderPid > 0) {
				const tIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && t.playerId === liveHolderPid);
				if (tIdx >= 0) usedTokenIdx.add(tIdx);
				gbAssigned[targetPos] = {
					playerId: liveHolderPid,
					playerName: tIdx >= 0 ? tokens[tIdx].playerName : '',
					hasChatToken: tIdx >= 0,
					fulfilledLive: true
				};
			}

			let selfUsedInOtherBatchGb = false;
			for (let k = 0; k < batchSize; k++) {
				if (k === targetPos || gbAssigned[k]) continue;
				if (didSelfAlreadyHoldInOtherBatchGb(ownerId, batch.items[k], p)) {
					const selfIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && t.isSelf);
					if (selfIdx >= 0) {
						usedTokenIdx.add(selfIdx);
						gbAssigned[k] = tokens[selfIdx];
						selfUsedInOtherBatchGb = true;
					}
				}
			}

			if (!gbAssigned[targetPos] && liveState?.partialByPid && liveState.partialByPid.size > 0) {
				const partIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && !t.isSelf && (liveState.partialByPid.get(t.playerId) || 0) > 0);
				if (partIdx >= 0) {
					usedTokenIdx.add(partIdx);
					gbAssigned[targetPos] = tokens[partIdx];
				}
			}

			let freeBatchSlots = 0;
			for (let k = 0; k < batchSize; k++) {
				if (!gbAssigned[k]?.direct) freeBatchSlots++;
			}
			const withinBatchCapacity = tokens.length <= freeBatchSlots;

			for (let k = 0; k < batchSize; k++) {
				if (gbAssigned[k]) continue;
				const nextIdx = tokens.findIndex((_, idx) => !usedTokenIdx.has(idx));
				if (nextIdx < 0) break;
				usedTokenIdx.add(nextIdx);
				gbAssigned[k] = tokens[nextIdx];
			}

			const chosen = gbAssigned[targetPos];
			if (chosen && !chosen.direct && chosen.playerId > 0) {
				if (!chosen.fulfilledLive || (chosen.playerId === myId && chosen.hasChatToken)) {
					outBySender.set(chosen.playerId, {
						playerId: chosen.playerId,
						playerName: chosen.playerName,
						isSelf: chosen.playerId === myId,
						place: p,
						sharedBatchOk: withinBatchCapacity
					});
				}
			}

			if (liveHolderPid === 0 && !chosen?.direct && !selfUsedInOtherBatchGb) {
				const anyUnusedOrElsewhereSelf = tokens.find(t => t.isSelf);
				if (anyUnusedOrElsewhereSelf && !outBySender.has(myId)) {
					outBySender.set(myId, {
						playerId: myId,
						playerName: anyUnusedOrElsewhereSelf.playerName,
						isSelf: true,
						place: p,
						sharedBatchOk: withinBatchCapacity
					});
				}
			}
		}

		return outBySender;
	}
