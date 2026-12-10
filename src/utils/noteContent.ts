import MarkdownIt from "markdown-it";

export type NoteCopyFormat = "markdown" | "plain" | "markdown-with-properties";

const markdown = new MarkdownIt();
const wikiLink = /!?\[\[([^\[\]\n]+)\]\]/y;

markdown.inline.ruler.before("link", "wikilink", (state, silent) => {
	wikiLink.lastIndex = state.pos;
	const match = wikiLink.exec(state.src);
	if (!match || wikiLink.lastIndex > state.posMax) return false;

	if (!silent) {
		const target = match[1];
		const separator = target.indexOf("|");
		state.push("text", "", 0).content = separator < 0
			? target
			: target.slice(separator + 1) || target.slice(0, separator);
	}
	state.pos = wikiLink.lastIndex;
	return true;
});

// Match only a complete block at the start of the note, including on Obsidian 1.4.
function withoutProperties(content: string): string {
	const opening = /^\uFEFF?---[ \t]*(?:\r\n|\n|\r)/.exec(content);
	if (!opening) return content;

	const rest = content.slice(opening[0].length);
	const closing = /^---[ \t]*(?:\r\n|\n|\r|$)/m.exec(rest);
	return closing ? rest.slice(closing.index + closing[0].length) : content;
}

function inlineText(tokens: MarkdownIt.Token[]): string {
	return tokens.map((token) => {
		switch (token.type) {
			case "text":
			case "code_inline":
				return token.content;
			case "image":
				return token.children ? inlineText(token.children) : token.content;
			case "softbreak":
			case "hardbreak":
				return "\n";
			default:
				return "";
		}
	}).join("");
}

function plainText(content: string): string {
	const tokens = markdown.parse(content, {});
	const parts: string[] = [];
	for (const [index, token] of tokens.entries()) {
		switch (token.type) {
			case "inline":
				parts.push(inlineText(token.children ?? []));
				break;
			case "paragraph_close":
				parts.push(token.hidden ? "\n" : "\n\n");
				break;
			case "heading_close":
			case "blockquote_close":
			case "bullet_list_close":
			case "ordered_list_close":
			case "table_close":
			case "hr":
				parts.push("\n");
				break;
			case "td_close":
			case "th_close":
				if (tokens[index + 1]?.type !== "tr_close") parts.push("\t");
				break;
			case "tr_close":
				parts.push("\n");
				break;
			case "fence":
			case "code_block":
				parts.push(token.content, "\n");
				break;
		}
	}
	return parts.join("").replace(/^\n+|\n+$/g, "");
}

export function formatNoteContent(content: string, format: NoteCopyFormat): string {
	if (format === "markdown-with-properties") return content;
	const body = withoutProperties(content);
	return format === "plain" ? plainText(body) : body;
}
