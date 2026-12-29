import { Button, IconButton, ChoiceSelect, ResourceViews } from "@folio/react";
import { useEffect, useState } from "react";
import { Check, Columns2, List, Minus, Plus, X } from "lucide-react";
import type { ReaderSettings, ReaderTheme } from "../state/model";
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

export function ReaderSettingsSheet(props: {
  txt: boolean;
  comicMode: boolean;
  fixedLayout: boolean;
  id: string;
  open: boolean;
  settings: ReaderSettings;
  onClose: () => void;
}) {
  const bookId = useReader((state) => state.activeBookId);
  const pdfColor = useReader((state) =>
    bookId ? state.settings.books?.[bookId]?.pdfColor : undefined,
  );
  const fixed = props.fixedLayout || props.comicMode;
  const [tab, setTab] = useState<"reading" | "typography">("reading");
  useEffect(() => {
    if (props.open) setTab("reading");
  }, [props.open]);
  const themes: ReadonlyArray<ReaderTheme> = ["day", "paper", "sage", "night"];
  const layouts: ReadonlyArray<ReaderSettings["layout"]> = ["scroll", "paged"];
  return (
    <ReaderSheet open={props.open} onClose={props.onClose} labelId="reader-mobile-settings-title">
      <section
        id={props.id}
        className="reader-mobile-sheet reader-settings-sheet"
        aria-labelledby="reader-mobile-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="reader-mobile-sheet-heading">
          <div>
            <strong id="reader-mobile-settings-title">阅读设置</strong>
          </div>
          <IconButton label="关闭阅读设置" onClick={props.onClose}>
            <X className="reader-icon" />
          </IconButton>
        </div>
        {!fixed && (
          <ResourceViews
            className="reader-settings-tabs"
            label="阅读设置分类"
            views={[
              { id: "reading", label: "阅读" },
              ...(!fixed ? [{ id: "typography" as const, label: "排版" }] : []),
            ]}
            value={tab}
            onValueChange={setTab}
          />
        )}
        <div key={tab} className="reader-mobile-settings-scroll">
          <div hidden={tab !== "reading"}>
            <section className="reader-mobile-setting-group" aria-labelledby="reader-theme-label">
              <span id="reader-theme-label" className="reader-mobile-setting-label">
                阅读主题
              </span>
              <div className="reader-mobile-setting-options" role="group" aria-label="阅读主题">
                {themes.map((theme) => (
                  <Button
                    variant="ghost"
                    key={theme}
                    className={`reader-mobile-setting-option ${props.settings.theme === theme ? "is-active" : ""}`}
                    onClick={() => reader.setSettings({ theme })}
                    aria-pressed={props.settings.theme === theme}
                  >
                    <i aria-hidden="true" data-paper={theme}>
                      Aa
                    </i>
                    <span>{themeLabel(theme)}</span>
                  </Button>
                ))}
              </div>
            </section>
            {!fixed && (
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
                        reader.setSettings({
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
                      字 Aa · {props.settings.fontSize}px
                    </span>
                    <IconButton
                      onClick={() =>
                        reader.setSettings({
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
                      onValueChange={(fontFamily) => reader.setSettings({ fontFamily })}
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
                      onChange={(e) => reader.setSettings({ lineHeight: Number(e.target.value) })}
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
                  <div
                    className="reader-mobile-setting-options reader-mobile-setting-options-two"
                    role="group"
                    aria-label="阅读方式"
                  >
                    {layouts.map((layout) => (
                      <Button
                        variant="ghost"
                        key={layout}
                        disabled={props.fixedLayout && layout === "paged"}
                        title={
                          props.fixedLayout && layout === "paged"
                            ? "PDF 使用连续页面阅读"
                            : undefined
                        }
                        className={`reader-mobile-setting-option ${props.settings.layout === layout ? "is-active" : ""}`}
                        onClick={() => reader.setSettings({ layout })}
                        aria-pressed={props.settings.layout === layout}
                      >
                        {layout === "scroll" ? (
                          <List className="reader-icon" />
                        ) : (
                          <Columns2 className="reader-icon" />
                        )}
                        <span>{layout === "scroll" ? "连续滚动" : "分页阅读"}</span>
                        {props.settings.layout === layout && <Check className="reader-icon" />}
                      </Button>
                    ))}
                  </div>
                </section>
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
              </>
            )}
            {props.fixedLayout && (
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
                        (pdfColor ?? (props.settings.theme === "night" ? "night" : "original")) ===
                        value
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
                      {(pdfColor ?? (props.settings.theme === "night" ? "night" : "original")) ===
                        value && <Check className="reader-icon" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
                <p className="reader-typography-note">
                  双指缩放查看细节，双击在放大与适合宽度间切换。图片、图表需要准确配色时请选择原色。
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
                <div
                  className="reader-mobile-setting-options reader-mobile-font-options"
                  role="group"
                  aria-label="英文字体"
                >
                  {READER_LATIN_FONT_OPTIONS.map((font) => (
                    <Button
                      variant="ghost"
                      key={font.id}
                      className={`reader-mobile-setting-option reader-mobile-font-option ${props.settings.latinFontFamily === font.id ? "is-active" : ""}`}
                      onClick={() => reader.setSettings({ latinFontFamily: font.id })}
                      aria-pressed={props.settings.latinFontFamily === font.id}
                    >
                      <strong style={{ fontFamily: `${font.stack}, sans-serif` }}>Ag</strong>
                      <span>{font.label}</span>
                      <small>{font.description}</small>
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
