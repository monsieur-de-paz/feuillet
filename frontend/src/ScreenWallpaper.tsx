import { useId, type CSSProperties } from "react";
import type { ScreenMotion } from "./screen-appearance";

type Colors = readonly [string, string, string];
const stars = [
  [90, 154, 2.1],
  [184, 265, 1.4],
  [262, 118, 2.4],
  [320, 375, 1.7],
  [410, 246, 2.6],
  [488, 175, 1.1],
  [580, 416, 2.1],
  [628, 192, 1.6],
  [710, 116, 2.5],
  [748, 344, 1.8],
  [838, 216, 2.1],
  [892, 487, 2.6],
  [1015, 94, 1.8],
  [1057, 376, 2.7],
  [1154, 240, 2.5],
  [1301, 178, 1.5],
  [1375, 299, 2.2],
  [100, 641, 2.1],
  [244, 535, 2.4],
  [342, 710, 1.9],
  [546, 665, 2.4],
  [702, 802, 2.7],
  [793, 629, 1.2],
  [974, 755, 2.7],
  [1139, 635, 2.4],
  [1171, 811, 1.6],
  [1274, 513, 2.5],
  [1379, 740, 3.0],
];

export function ScreenWallpaper({
  motif,
  colors,
  pace = 46,
  still = false,
  paused = false,
}: {
  motif: ScreenMotion;
  colors: Colors;
  pace?: number;
  still?: boolean;
  paused?: boolean;
}) {
  const name = "wallpaper-" + useId().replace(/[^a-z\d_-]/gi, "");
  const gradient = (id: string) => `url(#${name}-${id})`;
  return (
    <svg
      className="screen-wallpaper"
      data-motif={motif}
      data-moving={!still && pace > 0}
      data-paused={paused || undefined}
      style={
        { "--wallpaper-duration": `${52 - 0.36 * pace}s` } as CSSProperties
      }
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={name + "-ribbon"}
          x1="0%"
          y1="100%"
          x2="95%"
          y2="0%"
        >
          <stop offset="2%" stopColor={colors[2]} stopOpacity="0" />
          <stop offset="41%" stopColor={colors[0]} stopOpacity=".84" />
          <stop offset="72%" stopColor={colors[2]} stopOpacity=".46" />
          <stop offset="100%" stopColor={colors[0]} stopOpacity=".7" />
        </linearGradient>
        <linearGradient
          id={name + "-warm"}
          x1="10%"
          y1="100%"
          x2="100%"
          y2="4%"
        >
          <stop offset="5%" stopColor={colors[2]} stopOpacity="0" />
          <stop offset="55%" stopColor={colors[1]} stopOpacity=".58" />
          <stop offset="100%" stopColor={colors[1]} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={name + "-wave"} x1="0%" y1="0%" x2="92%" y2="95%">
          <stop offset="0%" stopColor={colors[0]} stopOpacity=".68" />
          <stop offset="46%" stopColor={colors[2]} stopOpacity=".29" />
          <stop offset="100%" stopColor={colors[1]} stopOpacity=".63" />
        </linearGradient>
        {colors.map((color, i) => (
          <radialGradient
            id={`${name}-orb${i}`}
            key={i}
            cx="35%"
            cy="28%"
            r="65%"
          >
            <stop offset="0%" stopColor={color} stopOpacity=".67" />
            <stop offset="57%" stopColor={color} stopOpacity=".28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>

      {motif === "reflets" && (
        <>
          <g data-wallpaper-drift="crest">
            <path
              d="M-364 1122C72 936 349 978 674 720 923 522 895 180 1107-87l398-80c-290 181-311 534-582 773C608 886 337 987-364 1122Z"
              fill={gradient("ribbon")}
              opacity=".73"
            />
            <path
              d="M-226 1077C173 922 502 891 731 702 992 485 955 176 1221-121"
              fill="none"
              stroke={gradient("ribbon")}
              strokeWidth="4.3"
              opacity=".92"
            />
            <path
              d="M-150 1062C224 921 520 919 764 723 1032 507 1033 128 1279-95"
              fill="none"
              stroke={colors[0]}
              strokeWidth="1.25"
              opacity=".42"
            />
            <path
              d="M70 1009C478 981 801 818 993 591 1199 346 1235 27 1429-99"
              fill="none"
              stroke={colors[2]}
              strokeWidth="2"
              opacity=".46"
            />
          </g>
          <g data-wallpaper-drift="fold">
            <path
              d="M-40 1053C422 1040 797 959 1030 795c249-176 305-487 505-554l170 62C1480 631 1235 912 708 1029c-276 61-436 78-748 24Z"
              fill={gradient("warm")}
              opacity=".72"
            />
            <path
              d="M280 1050C710 1002 1104 882 1331 641 1437 528 1513 360 1623 308"
              fill="none"
              stroke={colors[1]}
              strokeWidth="2"
              opacity=".38"
            />
          </g>
        </>
      )}

      {motif === "bulles" && (
        <>
          <g data-wallpaper-drift="crest">
            <circle cx="267" cy="197" r="329" fill={gradient("orb0")} />
            <circle
              cx="267"
              cy="197"
              r="286"
              stroke={colors[0]}
              fill="none"
              strokeWidth="2"
              opacity=".33"
            />
            <circle
              cx="360"
              cy="699"
              r="111"
              fill={gradient("orb2")}
              stroke={colors[2]}
              strokeOpacity=".36"
            />
          </g>
          <g data-wallpaper-drift="fold">
            <circle cx="1157" cy="640" r="404" fill={gradient("orb1")} />
            <circle
              cx="1157"
              cy="640"
              r="338"
              stroke={colors[1]}
              fill="none"
              strokeWidth="2.4"
              opacity=".36"
            />
            <circle
              cx="1096"
              cy="188"
              r="111"
              fill={gradient("orb2")}
              stroke={colors[2]}
              strokeOpacity=".31"
            />
            <circle
              cx="781"
              cy="434"
              r="72"
              fill={gradient("orb0")}
              stroke={colors[0]}
              strokeOpacity=".34"
            />
          </g>
        </>
      )}

      {motif === "aurore" && (
        <>
          <ellipse
            cx="349"
            cy="106"
            rx="540"
            ry="426"
            fill={gradient("orb0")}
            data-wallpaper-drift="crest"
          />
          <ellipse
            cx="1080"
            cy="658"
            rx="615"
            ry="460"
            fill={gradient("orb1")}
            data-wallpaper-drift="fold"
          />
          <g data-wallpaper-drift="tide" fill="none">
            <path
              d="M-190 450C184 588 263 120 615 282c351 162 457 436 1043 101"
              stroke={gradient("wave")}
              strokeWidth="110"
              opacity=".46"
            />
            <path
              d="M-190 505C248 627 315 208 662 370c369 173 541 342 957-28"
              stroke={gradient("ribbon")}
              strokeWidth="28"
              opacity=".51"
            />
            <path
              d="M-190 525C267 662 374 283 664 389c318 118 591 321 947-35"
              stroke={colors[0]}
              strokeWidth="2"
              opacity=".44"
            />
          </g>
        </>
      )}

      {motif === "ondes" && (
        <>
          <g data-wallpaper-drift="tide">
            <path
              d="M-220 623C87 746 431 184 739 336s498 240 856-9v656H-220Z"
              fill={gradient("wave")}
              opacity=".65"
            />
            <path
              d="M-220 623C87 746 431 184 739 336s498 240 856-9"
              fill="none"
              stroke={colors[0]}
              strokeWidth="2.5"
              opacity=".52"
            />
          </g>
          <g data-wallpaper-drift="fold">
            <path
              d="M-163 767C205 725 367 543 672 578s574 251 953-48v446H-163Z"
              fill={gradient("warm")}
              opacity=".86"
            />
            <path
              d="M-163 767C205 725 367 543 672 578s574 251 953-48"
              fill="none"
              stroke={colors[1]}
              strokeWidth="1.5"
              opacity=".47"
            />
            <path
              d="M-163 813C208 795 410 619 714 643s576 221 931-47"
              fill="none"
              stroke={colors[2]}
              strokeWidth="2.1"
              opacity=".41"
            />
          </g>
        </>
      )}

      {motif === "constellation" && (
        <>
          <ellipse
            data-wallpaper-drift="crest"
            cx="411"
            cy="341"
            rx="760"
            ry="600"
            fill={gradient("orb0")}
            opacity=".73"
          />
          <ellipse
            data-wallpaper-drift="fold"
            cx="1144"
            cy="768"
            rx="660"
            ry="513"
            fill={gradient("orb1")}
            opacity=".68"
          />
          <g
            data-wallpaper-drift="tide"
            stroke={colors[0]}
            fill="none"
            opacity=".34"
          >
            <path d="M90 154 184 265 320 375 410 246 488 175M262 118 410 246 580 416 748 344 838 216 1015 94M244 535 342 710 546 665 702 802 793 629 892 487 1057 376 1154 240 1301 178M974 755 1139 635 1171 811 1379 740 1274 513" />
          </g>
          <g data-wallpaper-drift="stars">
            {stars.map(([cx, cy, r], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill={colors[i % 3]}
                opacity={0.46 + (i % 4) * 0.13}
              />
            ))}
          </g>
        </>
      )}
    </svg>
  );
}
