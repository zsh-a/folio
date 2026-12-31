import { useReaderPaper } from "../state/useReaderPaper";
import { Button, IconButton, ChoiceSelect, ResourceViews, useAdaptiveLayout } from "@folio/react";
import { useEffect, useState } from "react";
import { Check, Minus, Plus, X } from "lucide-react";
import { useReaderMobile } from "./useReaderMobile";
import { pdfZoomSteps, setPdfMode, setPdfZoom } from "../reading/pdfPreferences";
import {
  pdfReadingMode,
  type PdfMode,
  type PdfTextSettings,
  type ReaderSettings,
  type ReaderTheme,
} from "../state/model";
import {
  READER_CJK_FONT_OPTIONS,
  READER_LATIN_FONT_OPTIONS,
  readerFontStack,
} from "../typography/readerTypography";
import { clamp, themeLabel } from "../reading/readerPresentation";
import { getReaderState, reader } from "../state/store";
import { useReader } from "../state/useReader";
import { ReaderTypographySettings } from "../typography/ReaderTypographySettings";

import { ReaderSheet } from "./ReaderSheet";
import "./pdf-settings.css";

function PdfZoomChoice({ zoom }: { zoom: number | "width" | "page" }) {
  const steps =
    typeof zoom === "number" && !pdfZoomSteps.includes(zoom)
      ? [zoom, ...pdfZoomSteps]
      : pdfZoomSteps;
  return (
    <section className="reader-mobile-setting-group reader-quick-type">
      <div className="reader-typeface">
        页面缩放
        <ChoiceSelect<number | "width" | "page">
          label="PDF 缩放"
          value={zoom}
          options={[
            { value: "width", label: "适合宽度" },
            { value: "page", label: "适合整页" },
            ...steps.map((step) => ({ value: step, label: `${Math.round(step * 1000) / 10}%` })),
          ]}
          onValueChange={setPdfZoom}
        />
      </div>
    </section>
  );
}

export function ReaderSettingsSheet(props: {
  txt: boolean;
  comicMode: boolean;
  fixedLayout: boolean;
  id: string;
  open: boolean;
  settings: ReaderSettings;
  onClose: () => void;
}) {
  const layout = useAdaptiveLayout();
  const bookId = useReader((state) => state.activeBookId);
  const mobile = useReaderMobile();
  const bookSettings = bookId ? props.settings.books?.[bookId] : undefined;
  const pdfColor = bookSettings?.pdfColor;
  const pdfMode =
    bookId && props.fixedLayout && !props.comicMode
      ? pdfReadingMode(props.settings, bookId, mobile)
      : undefined;
  const zoomMode = bookSettings?.pdfZoomMode ?? (bookSettings?.pdfZoom ? "custom" : "width");
  const setText = (change: PdfTextSettings) => {
    if (pdfMode !== "flow" || !bookId) return reader.setSettings(change);
    const { books } = getReaderState().settings;
    const prefs = books?.[bookId];
    reader.setSettings({
      books: { ...books, [bookId]: { ...prefs, pdfText: { ...prefs?.pdfText, ...change } } },
    });
  };
  const paper = useReaderPaper();
  const fixed = props.fixedLayout || props.comicMode;
  const [tab, setTab] = useState<"reading" | "typography">("reading");
  useEffect(() => {
    if (props.open) setTab("reading");
  }, [props.open]);
  const themes: ReadonlyArray<ReaderTheme> = ["auto", "day", "paper", "sage", "night"];
  return (
    <ReaderSheet open={props.open} onClose={props.onClose} labelId="reader-mobile-settings-title">
      <section
        id={props.id}
        className="reader-mobile-sheet reader-settings-sheet"
        aria-labelledby="reader-mobile-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="reader-mobile-sheet-heading ui-panel-heading">
          <strong id="reader-mobile-settings-title" hidden={!fixed && layout !== "medium"}>
            阅读设置
          </strong>
          {!fixed && (
            <ResourceViews
              className="reader-settings-tabs"
              label="阅读设置分类"
              views={[
                { id: "reading", label: "阅读" },
                { id: "typography", label: "排版" },
              ]}
              value={tab}
              onValueChange={setTab}
            />
          )}
          <IconButton label="关闭阅读设置" onClick={props.onClose}>
            <X className="reader-icon" />
          </IconButton>
        </div>
        <div key={tab} className="reader-mobile-settings-scroll">
          <div className="reader-preferences" hidden={tab !== "reading"}>
            {pdfMode && (
              <ResourceViews<PdfMode>
                className="pdf-reading-modes"
                label="PDF 阅读模式"
                views={[
                  { id: "flow", label: "舒适阅读" },
                  { id: "smart", label: "智能适宽" },
                  { id: "original", label: "原版阅读" },
                ]}
                value={pdfMode}
                onValueChange={setPdfMode}
              />
            )}
            {mobile && pdfMode === "original" && (
              <PdfZoomChoice
                zoom={zoomMode === "custom" ? (bookSettings?.pdfZoom ?? 1) : zoomMode}
              />
            )}
            <section className="reader-mobile-setting-group" aria-labelledby="reader-theme-label">
              <span id="reader-theme-label" className="reader-mobile-setting-label">
                阅读主题
              </span>
              <div className="reader-mobile-setting-options" role="group" aria-label="阅读主题">
                {themes.map((theme) => (
                  <Button
                    variant="ghost"
                    key={theme}
                    className="reader-paper-option"
                    title={themeLabel(theme)}
                    aria-label={themeLabel(theme)}
                    onClick={() => reader.setSettings({ theme })}
                    aria-pressed={props.settings.theme === theme}
                  >
                    <i aria-hidden="true" data-paper={theme}>
                      {props.settings.theme === theme && <Check size={14} />}
                    </i>
                  </Button>
                ))}
              </div>
            </section>
            {(!fixed || pdfMode === "flow") && (
              <>
                <section
                  className="reader-mobile-setting-group"
                  aria-labelledby="reader-font-label"
                >
                  <span id="reader-font-label" className="reader-mobile-setting-label">
                    正文字号
                  </span>
                  <div className="reader-mobile-font-stepper">
                    <IconButton
                      onClick={() =>
                        setText({
                          fontSize: clamp(props.settings.fontSize - 1, 15, 26),
                        })
                      }
                      disabled={props.settings.fontSize <= 15}
                      label="减小字号"
                    >
                      <Minus className="reader-icon" />
                    </IconButton>
                    <span
                      aria-live="polite"
                      style={{
                        fontFamily: readerFontStack(props.settings),
                        fontSize: props.settings.fontSize,
                      }}
                    >
                      字 Aa <small>{props.settings.fontSize} px</small>
                    </span>
                    <IconButton
                      onClick={() =>
                        setText({
                          fontSize: clamp(props.settings.fontSize + 1, 15, 26),
                        })
                      }
                      disabled={props.settings.fontSize >= 26}
                      label="增大字号"
                    >
                      <Plus className="reader-icon" />
                    </IconButton>
                  </div>
                </section>
                <section className="reader-mobile-setting-group reader-quick-type">
                  <div className="reader-typeface">
                    正文字体
                    <ChoiceSelect<ReaderSettings["fontFamily"]>
                      label="正文字体"
                      value={props.settings.fontFamily}
                      options={READER_CJK_FONT_OPTIONS.map((font) => ({
                        value: font.id,
                        label: font.label,
                      }))}
                      onValueChange={(fontFamily) => setText({ fontFamily })}
                    />
                  </div>
                  <label>
                    行距
                    <input
                      aria-label="行距"
                      type="range"
                      min={1.3}
                      max={2.4}
                      step={0.05}
                      value={props.settings.lineHeight}
                      onChange={(e) => setText({ lineHeight: Number(e.target.value) })}
                    />
                    <output>{props.settings.lineHeight.toFixed(2)}</output>
                  </label>
                </section>
                <section
                  className="reader-mobile-setting-group"
                  aria-labelledby="reader-layout-label"
                >
                  <span id="reader-layout-label" className="reader-mobile-setting-label">
                    阅读方式
                  </span>
                  <ResourceViews<ReaderSettings["layout"]>
                    label="阅读方式"
                    views={[
                      { id: "scroll", label: "连续滚动" },
                      { id: "paged", label: "分页阅读" },
                    ]}
                    value={props.settings.layout}
                    onValueChange={(layout) => setText({ layout })}
                  />
                </section>
                {!fixed && (
                  <section
                    className="reader-mobile-setting-group"
                    aria-labelledby="reader-width-label"
                  >
                    <span id="reader-width-label" className="reader-mobile-setting-label">
                      正文宽度
                    </span>
                    <ResourceViews
                      className="reader-width-switch"
                      label="正文宽度"
                      value={props.settings.contentWidth}
                      views={[
                        { id: "narrow", label: "舒适" },
                        { id: "wide", label: "宽屏" },
                      ]}
                      onValueChange={(contentWidth: ReaderSettings["contentWidth"]) =>
                        reader.setSettings({ contentWidth })
                      }
                    />
                  </section>
                )}
              </>
            )}
            {pdfMode === "flow" && (
              <p className="reader-typography-note">图表、扫描页等不适合重排的页面保留原版。</p>
            )}
            {props.fixedLayout && pdfMode !== "flow" && (
              <section className="reader-mobile-setting-group" aria-label="PDF 页面颜色">
                <span className="reader-mobile-setting-label">PDF 页面颜色</span>
                <div
                  className="reader-mobile-setting-options"
                  role="group"
                  aria-label="PDF 页面颜色"
                >
                  {(["original", "paper", "night"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className="reader-mobile-setting-option reader-pdf-color-option"
                      data-pdf-color={value}
                      aria-pressed={
                        (pdfColor ?? (paper === "night" ? "night" : "original")) === value
                      }
                      onClick={() => {
                        if (!bookId) return;
                        const books = getReaderState().settings.books ?? {};
                        reader.setSettings({
                          books: { ...books, [bookId]: { ...books[bookId], pdfColor: value } },
                        });
                      }}
                    >
                      <span className="reader-pdf-color-sample" aria-hidden="true">
                        Aa
                      </span>
                      <span>
                        {value === "original" ? "原色" : value === "paper" ? "柔和纸色" : "夜间"}
                      </span>
                      {(pdfColor ?? (paper === "night" ? "night" : "original")) === value && (
                        <Check className="reader-icon" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
                <p className="reader-typography-note">
                  {pdfMode === "smart"
                    ? "自动收起页面留白，切到原版阅读可查看完整页面。"
                    : pdfMode === "original"
                      ? "双指缩放查看细节。图片、图表需要准确配色时请选择原色。"
                      : "双指缩放查看细节，双击在放大与适合宽度间切换。图片、图表需要准确配色时请选择原色。"}
                </p>
              </section>
            )}
          </div>
          {!fixed && (
            <div hidden={tab !== "typography"}>
              <ReaderTypographySettings
                settings={props.settings}
                txtPaged={props.txt && props.settings.layout === "paged"}
                fixedLayout={props.fixedLayout || props.comicMode}
              />
              <section
                className="reader-mobile-setting-group"
                aria-labelledby="reader-latin-font-family-label"
              >
                <span id="reader-latin-font-family-label" className="reader-mobile-setting-label">
                  英文字体
                </span>
                <div className="reader-font-list" role="group" aria-label="英文字体">
                  {READER_LATIN_FONT_OPTIONS.map((font) => (
                    <Button
                      variant="ghost"
                      key={font.id}
                      className="reader-font-option"
                      onClick={() => reader.setSettings({ latinFontFamily: font.id })}
                      aria-pressed={props.settings.latinFontFamily === font.id}
                    >
                      <strong
                        aria-hidden="true"
                        style={{ fontFamily: `${font.stack}, sans-serif` }}
                      >
                        Ag
                      </strong>
                      <span>
                        {font.label}
                        {font.description && <small>{font.description}</small>}
                      </span>
                      {props.settings.latinFontFamily === font.id && (
                        <Check className="reader-icon" />
                      )}
                    </Button>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </section>
    </ReaderSheet>
  );
}
