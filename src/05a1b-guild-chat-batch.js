// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	const RESERVED_GB_SHORT_TOKENS = new Set([
		'bv', 'fp', 'xp', 'vb', 'ok', 'jj', 'nn', 'ne', 'jo', 'pls', 'plz',
		'dik', 'diky', 'thx', 'vse', 'all', 'full', 'od', 'do', 'za', 'na', 'po', 've', 'ze'
	]);

	const EXTRA_GB_NICKNAMES = [
		{ match: 'observator', short: ['obs'], words: ['observ'] },
		{ match: 'casska', short: ['ck'], words: ['cask', 'cassk', 'katedral'] },
		{ match: 'letajici ostrov', short: ['lo'], words: ['ostrov'] },
		{ match: 'arkticka oranzerie', short: ['ao'], words: ['oranz'] },
		{ match: 'castel del monte', short: ['cdm'], words: ['castel', 'kastel', 'monte'] },
		{ match: 'socha dia', short: ['sd'], words: ['diov', 'zeus', 'dia'] },
		{ match: 'alcatraz', short: ['alc', 'alk'], words: ['alca', 'alka', 'alcatraz'] },
		{ match: 'terakotova armada', short: ['ta'], words: ['terakot', 'tera'] },
		{ match: 'hrad himeji', short: ['hh'], words: ['himeji', 'himej'] },
		{ match: 'modra galaxie', short: ['mg'], words: ['galax'] },
		{ match: 'vesmirny transporter', short: ['vt'], words: ['transport', 'transp'] },
		{ match: 'chram relikvii', short: ['cr', 'chr'], words: ['relikv'] },
		{ match: 'chram vasila', short: ['chvb', 'cvb'], words: ['vasil'] },
		{ match: 'mys canaveral', short: ['mc'], words: ['canaveral', 'mys'] },
		{ match: 'alexandrijsky majak', short: ['am'], words: ['majak', 'alexandr'] },
		{ match: 'hagia sophia', short: ['hs'], words: ['hagi', 'sophi'] },
		{ match: 'babylonska vez', short: ['bab'], words: ['babylon', 'babyl'] },
		{ match: 'destny prales', short: ['dp'], words: ['prales'] },
		{ match: 'semenna banka', short: ['sb'], words: ['semenn', 'semenk'] },
		{ match: 'projekt virgo', short: ['pv'], words: ['virgo'] },
		{ match: 'hvezdny pozorovatel', short: ['hp'], words: ['pozorovatel'] },
		{ match: 'jadro umele inteligence', short: ['jui', 'ai'], words: ['jadro'] },
		{ match: 'kraken', short: ['krak'], words: ['kraken'] },
		{ match: 'inovacni vez', short: ['iv'], words: ['inovac'] },
		{ match: 'frontenac', short: ['cf', 'chf'], words: ['frontenac', 'front'] },
		{ match: 'atomium', short: ['atom'], words: ['atomi'] },
		{ match: 'dynamicka vez', short: ['dv'], words: ['dynamick'] },
		{ match: 'vez smiru', short: ['vs'], words: ['smir'] },
		{ match: 'pegas', short: ['peg'], words: ['pegas'] },
		{ match: 'hydra', short: ['hyd'], words: ['hydr'] },
		{ match: 'kentaur', short: ['ken'], words: ['kentaur'] },
		{ match: 'sifon roztristeneho', short: ['sro', 'sr', 'sif'], words: ['sifon', 'roztrist'] },
		{ match: 'katalyzator', short: ['kk', 'kat'], words: ['katalyz', 'katal'] },
		{ match: 'valecna lod', short: ['hvl', 'vl', 'lod'], words: ['valecn', 'hvezdn'] }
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

	function findBatchOrdinalSpans(normText, idx, batchSize) {
		const spans = [];
		const hasDigits = /\d/.test(normText);
		const patterns = [];
		if (idx === 0) {
			patterns.push(/\b(horni)\b/g);
			if (hasDigits) patterns.push(/\b(prvni)\b/g);
			patterns.push(/(?:^|\s)(1\s*\.)(?=\s*(?:vb|budov\w*|(?:p\s*)?[1-7]\b))/g);
		} else if (idx === 1) {
			if (batchSize === 2) patterns.push(/\b(spodni|dolni|posledni)\b/g);
			else patterns.push(/\b(prostredni)\b/g);
			if (hasDigits) patterns.push(/\b(druh[aey])\b/g);
			patterns.push(/(?:^|\s)(2\s*\.)(?=\s*(?:vb|budov\w*|(?:p\s*)?[1-7]\b))/g);
		} else if (idx === 2) {
			if (batchSize === 3) patterns.push(/\b(spodni|dolni|posledni)\b/g);
			if (hasDigits) patterns.push(/\b(treti)\b/g);
			patterns.push(/(?:^|\s)(3\s*\.)(?=\s*(?:vb|budov\w*|(?:p\s*)?[1-7]\b))/g);
		} else if (idx === batchSize - 1) {
			patterns.push(/\b(spodni|dolni|posledni)\b/g);
		}
		for (const re of patterns) {
			let m;
			while ((m = re.exec(normText)) !== null) {
				const st = m.index + (m[0].length - m[1].length);
				spans.push({ start: st, end: st + m[1].length, token: m[1] });
			}
		}
		return spans;
	}

	function extractClauseForTargetGb(rawText, targetItem, batchItems) {
		const normText = normChatMatchText(rawText);
		if (!normText) return { scope: 'none', text: '' };
		if (!Array.isArray(batchItems) || batchItems.length <= 1) {
			return { scope: 'batch', text: rawText };
		}

		const targetIdx = batchItems.indexOf(targetItem);
		const hitsByIdx = new Map();
		for (let idx = 0; idx < batchItems.length; idx++) {
			const it = batchItems[idx];
			if (!it?.profile) continue;
			const sp = [
				...findProfileSpansInText(normText, it.profile),
				...findBatchOrdinalSpans(normText, idx, batchItems.length)
			].sort((a, b) => a.start - b.start);
			if (sp.length > 0) hitsByIdx.set(idx, sp);
		}
		if (hitsByIdx.size === 0) {
			return { scope: 'batch', text: rawText };
		}

		const targetKey = targetItem.profile.typeKey;
		const matchingIdxs = [];
		for (const [idx, sp] of hitsByIdx.entries()) {
			if (idx === targetIdx || (targetIdx < 0 && batchItems[idx]?.profile?.typeKey === targetKey)) {
				matchingIdxs.push(idx);
			} else if (batchItems[idx]?.profile?.typeKey === targetKey && findProfileSpansInText(normText, targetItem.profile).length > 0) {
				matchingIdxs.push(idx);
			}
		}
		if (matchingIdxs.length === 0) {
			return { scope: 'other', text: null };
		}

		const stripSpans = (str, spList) => {
			let out = str;
			for (const sp of spList.slice().sort((a, b) => b.start - a.start)) {
				out = out.slice(0, sp.start) + ' ' + out.slice(sp.end);
			}
			return out.trim();
		};

		const distinctHitKeys = new Set(Array.from(hitsByIdx.keys()).map(i => `${batchItems[i]?.profile?.typeKey || i}_${findBatchOrdinalSpans(normText, i, batchItems.length).length > 0 ? i : 't'}`));
		if (distinctHitKeys.size === 1) {
			return { scope: 'direct', text: stripSpans(normText, hitsByIdx.get(matchingIdxs[0])) };
		}

		const segments = normText.split(/[,;/|\n]+/);
		if (segments.length > 1) {
			const matchingSegs = [];
			for (const seg of segments) {
				const tSpans = [
					...findProfileSpansInText(seg, targetItem.profile),
					...(targetIdx >= 0 ? findBatchOrdinalSpans(seg, targetIdx, batchItems.length) : [])
				];
				if (tSpans.length > 0) matchingSegs.push(stripSpans(seg, tSpans));
			}
			if (matchingSegs.length > 0) {
				return { scope: 'direct', text: matchingSegs.join(' ') };
			}
		}

		const allSpans = [];
		for (const [idx, spList] of hitsByIdx.entries()) {
			const isTarget = matchingIdxs.includes(idx);
			for (const sp of spList) allSpans.push({ isTarget, start: sp.start, end: sp.end });
		}
		allSpans.sort((a, b) => a.start - b.start);
		const prefixBeforeFirst = normText.slice(0, allSpans[0].start);
		const numbersBeforeAlias = /\d/.test(prefixBeforeFirst) && !/\d/.test(normText.slice(allSpans[allSpans.length - 1].end));

		const pieces = [];
		for (let i = 0; i < allSpans.length; i++) {
			if (!allSpans[i].isTarget) continue;
			const segStart = numbersBeforeAlias ? (i > 0 ? allSpans[i - 1].end : 0) : allSpans[i].end;
			const segEnd = numbersBeforeAlias ? allSpans[i].start : ((i + 1) < allSpans.length ? allSpans[i + 1].start : normText.length);
			pieces.push(normText.slice(segStart, segEnd));
		}
		return { scope: 'direct', text: pieces.join(' ').trim() };
	}
