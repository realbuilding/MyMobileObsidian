import { MarkdownView, Modal, Notice, Setting } from "obsidian";
import type MyMobilePlugin from "../main";
import { formatNoteContent } from "../utils/noteContent";
import type { NoteCopyFormat } from "../utils/noteContent";

const COPY_LABEL = "一键复制笔记内容";
const COPY_FORMATS = [
	{ id: "markdown", label: "Markdown 正文" },
	{ id: "plain", label: "纯文本" },
	{ id: "markdown-with-properties", label: "Markdown（含顶部属性）" },
] as const;

export function registerCopyNote(plugin: MyMobilePlugin): void {
	const { workspace } = plugin.app;
	for (const { id, label } of COPY_FORMATS.slice(0, 2)) {
		plugin.addCommand({
			id: `copy-note-${id}`,
			name: `${COPY_LABEL}（${label}）`,
			icon: "copy",
			checkCallback: (checking) => {
				const view = workspace.getActiveViewOfType(MarkdownView);
				if (!view?.file) return false;
				if (!checking) void copyNote(view, id);
				return true;
			},
		});
	}

	plugin.registerEvent(workspace.on("file-menu", (menu, file, _source, leaf) => {
		const view = leaf?.view ?? workspace.getActiveViewOfType(MarkdownView);
		if (!(view instanceof MarkdownView) || view.file !== file) return;

		menu.addItem((item) => item.setTitle(COPY_LABEL).setIcon("copy").onClick(() => {
			const modal = new Modal(plugin.app);
			modal.setTitle(COPY_LABEL);
			for (const { id, label } of COPY_FORMATS) {
				new Setting(modal.contentEl).setName(label).addButton((button) =>
					button.setButtonText("复制").onClick(async () => {
						if (view.file === file && await copyNote(view, id)) modal.close();
					})
				);
			}
			modal.onClose = () => modal.contentEl.empty();
			modal.open();
		}));
	}));
}

async function copyNote(view: MarkdownView, format: NoteCopyFormat): Promise<boolean> {
	const doc = view.containerEl.ownerDocument;
	try {
		// Get the live document synchronously so the clipboard write starts during the tap.
		const text = formatNoteContent(view.getViewData(), format);
		if (!text.trim()) {
			new Notice("没有可复制的笔记内容");
			return false;
		}
		const clipboard = doc.defaultView?.navigator.clipboard;
		if (clipboard) {
			try {
				await clipboard.writeText(text);
			} catch {
				copyWithSelection(doc, text);
			}
		} else {
			copyWithSelection(doc, text);
		}
		new Notice("笔记内容已复制");
		return true;
	} catch {
		new Notice("复制失败，请重试");
		return false;
	}
}

function copyWithSelection(doc: Document, text: string): void {
	const previousFocus = doc.activeElement;
	const input = doc.createElement("textarea");
	input.value = text;
	input.readOnly = true;
	input.style.position = "fixed";
	input.style.opacity = "0";
	doc.body.appendChild(input);
	try {
		input.select();
		input.setSelectionRange(0, text.length);
		if (!doc.execCommand("copy")) throw new Error("Clipboard unavailable");
	} finally {
		input.remove();
		if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
	}
}
