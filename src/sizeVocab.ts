/**
 * Vocabulary for the natural-language size spec (`@niconico Bad Apple!! | large`).
 *
 * Every language's words are accepted regardless of Obsidian's UI language,
 * so that the same note renders at the same size on every device.
 *
 * en / ja / zh are shared with Text to Map. The other languages cover the
 * plugin's 15 UI languages (zh covers both Simplified and Traditional);
 * corrections from native speakers are welcome.
 * Entries are compared after NFKC normalization and lower-casing.
 */

export interface SizeVocab {
	small: string[];
	medium: string[];
	large: string[];
	xlarge: string[];
	/** Word that introduces a height value: 高さ400 */
	height: string[];
	/** Word that introduces a width value: 幅60% */
	width: string[];
	/** "half", combined with a width word: 幅半分 / half width */
	half: string[];
}

export const SIZE_VOCAB: Record<string, SizeVocab> = {
	en: {
		small: ["small", "smaller"],
		medium: ["medium", "normal", "default"],
		large: ["large", "larger", "big", "bigger"],
		xlarge: ["extra large", "extra-large", "x-large", "xl", "huge"],
		height: ["height"],
		width: ["width"],
		half: ["half"],
	},
	ja: {
		// 形容詞・漢字1字・連用形・「〜め」の4形を同じ扱いにする（仕様書）
		small: ["小さい", "小", "小さく", "小さめ"],
		medium: ["普通", "中"],
		large: ["大きい", "大", "大きく", "大きめ"],
		xlarge: ["特大"],
		height: ["高さ"],
		width: ["幅", "横幅"],
		half: ["半分"],
	},
	zh: {
		// 簡体字・繁体字を同じ表に入れる
		small: ["小", "小一点", "小一點"],
		medium: ["中", "普通", "默认", "默認"],
		large: ["大", "大一点", "大一點"],
		xlarge: ["特大", "超大"],
		height: ["高度"],
		width: ["宽度", "寬度"],
		half: ["一半"],
	},
	de: {
		small: ["klein", "kleiner"],
		medium: ["mittel", "normal", "standard"],
		large: ["groß", "gross", "größer", "grösser"],
		xlarge: ["sehr groß", "sehr gross", "riesig"],
		height: ["höhe"],
		width: ["breite"],
		half: ["halbe", "halb"],
	},
	es: {
		small: ["pequeño", "pequeña", "chico"],
		medium: ["mediano", "mediana", "normal"],
		large: ["grande", "más grande"],
		xlarge: ["muy grande", "enorme", "extragrande"],
		height: ["altura", "alto"],
		width: ["ancho", "anchura"],
		half: ["mitad"],
	},
	fr: {
		small: ["petit", "petite", "plus petit"],
		medium: ["moyen", "moyenne", "normal"],
		large: ["grand", "grande", "plus grand"],
		xlarge: ["très grand", "très grande", "énorme"],
		height: ["hauteur"],
		width: ["largeur"],
		half: ["moitié", "demi"],
	},
	id: {
		small: ["kecil"],
		medium: ["sedang", "normal"],
		large: ["besar"],
		xlarge: ["sangat besar", "ekstra besar"],
		height: ["tinggi"],
		width: ["lebar"],
		half: ["setengah"],
	},
	it: {
		small: ["piccolo", "piccola"],
		medium: ["medio", "media", "normale"],
		large: ["grande", "più grande"],
		xlarge: ["molto grande", "enorme"],
		height: ["altezza"],
		width: ["larghezza"],
		half: ["metà"],
	},
	ko: {
		small: ["작게", "작은", "작음"],
		medium: ["보통", "중간"],
		large: ["크게", "큰", "큼"],
		xlarge: ["아주 크게", "매우 크게", "특대"],
		height: ["높이"],
		width: ["너비", "폭"],
		half: ["절반"],
	},
	pt: {
		small: ["pequeno", "pequena"],
		medium: ["médio", "média", "normal"],
		large: ["grande", "maior"],
		xlarge: ["muito grande", "enorme"],
		height: ["altura"],
		width: ["largura"],
		half: ["metade"],
	},
	ru: {
		small: ["маленький", "мелкий"],
		medium: ["средний", "обычный"],
		large: ["большой", "крупный"],
		xlarge: ["очень большой", "огромный"],
		height: ["высота"],
		width: ["ширина"],
		half: ["половина"],
	},
	tr: {
		small: ["küçük"],
		medium: ["orta", "normal"],
		large: ["büyük"],
		xlarge: ["çok büyük", "devasa"],
		height: ["yükseklik"],
		width: ["genişlik"],
		half: ["yarım", "yarı"],
	},
	uk: {
		small: ["маленький", "малий"],
		medium: ["середній", "звичайний"],
		large: ["великий"],
		xlarge: ["дуже великий", "величезний"],
		height: ["висота"],
		width: ["ширина"],
		half: ["половина"],
	},
	vi: {
		small: ["nhỏ"],
		medium: ["vừa", "trung bình", "bình thường"],
		large: ["lớn", "to"],
		xlarge: ["rất lớn", "cực lớn"],
		height: ["chiều cao", "cao"],
		width: ["chiều rộng", "rộng"],
		half: ["một nửa", "nửa"],
	},
};
