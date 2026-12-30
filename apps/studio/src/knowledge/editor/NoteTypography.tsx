import { ResourceViews } from "@folio/react";
import { Check } from "lucide-react";
import { useReadingSettings } from "./useReadingSettings";
import "./typography.css";

export function NoteTypography() {
  const { settings, updateSettings } = useReadingSettings();
  return (
    <div className="kn-typesetting">
      <ResourceViews
        className="kn-fonts"
        label="阅读字体"
        value={settings.font}
        onValueChange={(font) => updateSettings({ font })}
        views={[
          {
            id: "sans",
            label: "MiSans",
            preview: (
              <>
                <b>山海 Aa</b>MiSans
                <Check size={14} />
              </>
            ),
          },
          {
            id: "serif",
            label: "衬线",
            preview: (
              <>
                <b className="kn-serif">山海 Aa</b>衬线
                <Check size={14} />
              </>
            ),
          },
        ]}
      />
      <div className="kn-type-row">
        <span>字号</span>
        <ResourceViews
          label="正文字号"
          value={settings.fontSize}
          onValueChange={(fontSize) => updateSettings({ fontSize })}
          views={[
            { id: "small", label: "小", preview: <span style={{ fontSize: 13 }}>A</span> },
            { id: "standard", label: "标准", preview: <span style={{ fontSize: 16 }}>A</span> },
            { id: "large", label: "大", preview: <span style={{ fontSize: 20 }}>A</span> },
          ]}
        />
      </div>
      <div className="kn-type-row">
        <span>行高</span>
        <ResourceViews
          label="正文行高"
          value={settings.lineHeight}
          onValueChange={(lineHeight) => updateSettings({ lineHeight })}
          views={[
            { id: "compact", label: "紧凑" },
            { id: "standard", label: "标准" },
            { id: "loose", label: "宽松" },
          ]}
        />
      </div>
    </div>
  );
}
