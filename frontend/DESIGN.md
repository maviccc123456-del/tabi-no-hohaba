---
version: alpha
name: elderly-healthcare-app-design
description: 高齢者が無理なく使い続けられるヘルスケアアプリのためのデザインシステム。国立長寿医療研究センターの「介護予防アプリのアドヒアランスを高めるための手法に関する研究開発」要件定義書（AMED JP23rea522109h0001）のデザインガイドラインおよびUI/UXレビュー所見を、実装可能なトークンとコンポーネント定義に落とし込んだもの。設計の背骨は3つ。第一に加齢による視力・コントラスト感度・色覚の変化を前提とした本文18px下限とコントラスト比7対1の徹底、第二にタップ誤操作を織り込んだ56px以上のターゲットと確認・取り消し導線、第三にニールセンの10ヒューリスティックスを画面レビューの共通言語として据えること。配色は藍({colors.primary})を主役に柿色({colors.accent})を強調色として絞り、生成りの{colors.surface}でまぶしさを抑える。角丸は{rounded.lg}以上を基本とし、アイコンには必ずラベルを添える。
colors:
  primary: "#173f6e"
  primary-pressed: "#0f2c4f"
  primary-soft: "#e3ecf7"
  on-primary: "#ffffff"
  accent: "#8e3413"
  accent-pressed: "#6b240b"
  accent-soft: "#fcf0e9"
  on-accent: "#ffffff"
  semantic-success: "#155c31"
  semantic-success-soft: "#e6f2ea"
  semantic-warning: "#6e4200"
  semantic-warning-soft: "#fbf0dc"
  semantic-error: "#9b1b14"
  semantic-error-soft: "#fbe9e7"
  canvas: "#ffffff"
  surface: "#f5f3ef"
  surface-sunken: "#ebe8e2"
  surface-character: "#fff8e1"
  hairline: "#d5d0c8"
  hairline-strong: "#8f8a82"
  ink: "#1b1a18"
  ink-secondary: "#45423c"
  ink-muted: "#55514a"
  on-dark: "#ffffff"
  disabled-bg: "#ebe8e2"
  disabled-ink: "#8f8a82"
  focus-ring: "#1b1a18"

typography:
  display:
    fontFamily: UI Rounded
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1.4
  heading-1:
    fontFamily: UI Rounded
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.4
  heading-2:
    fontFamily: UI Rounded
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.5
  heading-3:
    fontFamily: UI Rounded
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.5
  body-lg:
    fontFamily: UI Rounded
    fontSize: 20px
    fontWeight: 400
    lineHeight: 1.7
  body-md:
    fontFamily: UI Rounded
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.7
  body-md-bold:
    fontFamily: UI Rounded
    fontSize: 18px
    fontWeight: 700
    lineHeight: 1.7
  body-reading:
    fontFamily: UD Gothic
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.8
  caption:
    fontFamily: UI Rounded
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: UI Rounded
    fontSize: 18px
    fontWeight: 700
    lineHeight: 1.4
  icon-label:
    fontFamily: UI Rounded
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.3
  button-lg:
    fontFamily: UI Rounded
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.3
  button-md:
    fontFamily: UI Rounded
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.3
  numeric-hero:
    fontFamily: UI Rounded
    fontSize: 40px
    fontWeight: 700
    lineHeight: 1.2

rounded:
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  full: 999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 20px
  xl: 24px
  xxl: 32px
  xxxl: 40px
  section: 48px
  section-lg: 64px
  target-gap: 16px

sizing:
  target-min: 44px
  target-default: 56px
  target-primary: 64px
  icon-sm: 24px
  icon-md: 32px
  icon-lg: 40px
  content-max: 600px

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-lg}"
    rounded: "{rounded.lg}"
    minHeight: "{sizing.target-primary}"
    padding: "16px 24px"
  button-primary-pressed:
    backgroundColor: "{colors.primary-pressed}"
    textColor: "{colors.on-primary}"
  button-primary-disabled:
    backgroundColor: "{colors.disabled-bg}"
    textColor: "{colors.disabled-ink}"
    border: "2px solid {colors.hairline}"
  button-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.button-lg}"
    rounded: "{rounded.lg}"
    minHeight: "{sizing.target-primary}"
    padding: "16px 24px"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.primary}"
    typography: "{typography.button-md}"
    rounded: "{rounded.lg}"
    minHeight: "{sizing.target-default}"
    padding: "12px 20px"
    border: "2px solid {colors.primary}"
  button-back:
    backgroundColor: "{colors.surface-sunken}"
    textColor: "{colors.ink}"
    typography: "{typography.button-md}"
    rounded: "{rounded.lg}"
    minHeight: "{sizing.target-default}"
    padding: "12px 20px"
    border: "2px solid {colors.hairline-strong}"
  button-destructive:
    backgroundColor: "{colors.semantic-error}"
    textColor: "{colors.on-dark}"
    typography: "{typography.button-md}"
    rounded: "{rounded.lg}"
    minHeight: "{sizing.target-default}"
    padding: "12px 20px"
  icon-tile:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.icon-label}"
    rounded: "{rounded.xl}"
    minHeight: "88px"
    padding: "12px"
    border: "2px solid {colors.hairline}"
    iconSize: "{sizing.icon-lg}"
  input-text:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.md}"
    minHeight: "{sizing.target-primary}"
    padding: "16px"
    border: "2px solid {colors.hairline-strong}"
  input-text-focus:
    border: "2px solid {colors.primary}"
    outline: "3px solid {colors.focus-ring}"
    outlineOffset: "2px"
  input-text-error:
    border: "2px solid {colors.semantic-error}"
    backgroundColor: "{colors.semantic-error-soft}"
  input-label:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    marginBottom: "{spacing.xs}"
  choice-row:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.lg}"
    minHeight: "{sizing.target-default}"
    padding: "16px"
    border: "2px solid {colors.hairline}"
    controlSize: "32px"
  choice-row-selected:
    backgroundColor: "{colors.primary-soft}"
    border: "3px solid {colors.primary}"
  card-base:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.xl}"
    padding: "{spacing.xl}"
    border: "1px solid {colors.hairline}"
  card-character:
    backgroundColor: "{colors.surface-character}"
    rounded: "{rounded.xxl}"
    padding: "{spacing.xl}"
    border: "1px solid {colors.hairline}"
  list-row:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-lg}"
    minHeight: "72px"
    padding: "16px"
    border: "1px solid {colors.hairline}"
  progress-bar:
    trackColor: "{colors.surface-sunken}"
    fillColor: "{colors.accent}"
    rounded: "{rounded.full}"
    height: "20px"
    labelTypography: "{typography.body-md-bold}"
  tab-bar-item:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.icon-label}"
    minHeight: "72px"
    iconSize: "{sizing.icon-md}"
  tab-bar-item-active:
    textColor: "{colors.primary}"
    backgroundColor: "{colors.primary-soft}"
    indicator: "4px solid {colors.primary}"
  alert-error:
    backgroundColor: "{colors.semantic-error-soft}"
    textColor: "{colors.semantic-error}"
    typography: "{typography.body-md-bold}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    border: "2px solid {colors.semantic-error}"
  alert-success:
    backgroundColor: "{colors.semantic-success-soft}"
    textColor: "{colors.semantic-success}"
    typography: "{typography.body-md-bold}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    border: "2px solid {colors.semantic-success}"
  modal-confirm:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.xxl}"
    padding: "{spacing.xxl}"
    titleTypography: "{typography.heading-2}"
    bodyTypography: "{typography.body-lg}"
    scrimColor: "rgba(27, 26, 24, 0.6)"
  help-button:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent}"
    typography: "{typography.icon-label}"
    rounded: "{rounded.full}"
    minHeight: "{sizing.target-default}"
    padding: "8px 16px"
    border: "2px solid {colors.accent}"
  focus-ring:
    outline: "3px solid {colors.focus-ring}"
    outlineOffset: "2px"
---

## Overview

高齢者向けヘルスケアアプリのためのデザインシステム。出典は国立長寿医療研究センター／AMEDによる「介護予防アプリのアドヒアランスを高めるための手法に関する研究開発」要件定義書で、同書の第2章「ヘルスケアアプリにおける高齢者向けデザインガイドライン」と、第3章「通いの場アプリにおけるUI・UXレビュー」の指摘事項を、そのまま実装に渡せるトークン・コンポーネント定義に変換したものが本ドキュメントである。

土台にあるのは、スティーブン・ブラッドリーの「デザインの欲求階層」の考え方。機能性・信頼性・ユーザビリティが満たされて初めて、その上に楽しさや創造性が乗る。高齢者は学習コストの高い操作を大きな負担と感じ、苦手意識に直結しやすいため、装飾や世界観づくりよりも先に「読める・押せる・戻れる」を確実に成立させる。本システムのトークンが軒並み一般的なUIより大きく、色数が少ないのはそのためである。

配色は**藍**（{colors.primary}）を主役に据える。加齢に伴う水晶体の黄変とコントラスト感度の低下を踏まえ、明度の低い濃色を主役にして白抜き文字を載せる構成にしており、白背景に対して10.65対1、白文字を載せて10.65対1を確保している。強調は**柿色**（{colors.accent}）1色に絞り、機能ごとにテーマカラーを増やしていくやり方を避ける。これは元アプリのレビューで「多数の色を使用し機能単位で配色を決定しているため全体的に雑多な印象」と指摘された点への直接の応答である。背景は純白ではなく生成りの{colors.surface}を基調とし、光のまぶしさへの感度が上がった目に対して画面の輝度を落とす。

タイポグラフィは**本文18px下限・既定20px**、行の高さ170%。ガイドラインが示す「シニア層向けには18〜24px程度が望ましい」「行の高さは150〜200%」に沿う。書体は丸ゴシック系をUI全体に用い、長文にはUDフォントを充てる。指定単位はremとし、200%までの拡大で情報が失われないことを実装要件とする。

タップ領域は最小44px、既定56px、主要CTAは64px。隣接するタップ対象のあいだには最低16pxの間隔を置く。アイコンは必ずラベルとセットで表示し、単独のアイコンだけで機能を表すことをしない。

**Key Characteristics:**
- 本文18px下限・既定20px、行の高さ170%、rem指定で200%拡大に耐える
- 文字コントラスト比は原則7対1以上（WCAG AA 4.5対1ではなくAAA相当を既定線とする）
- 主役色は藍1色、強調色は柿色1色。機能ごとのテーマカラーは持たない
- 生成りの{colors.surface}を基調にして画面の輝度とまぶしさを抑える
- タップ領域56px既定・主要CTA64px、隣接ターゲット間16px
- アイコンは常にラベル付き。抽象的・装飾的なアイコンを使わない
- 角丸は{rounded.lg}（16px）以上。柔らかく親しみやすい印象を担保する
- 不可逆な操作の前には確認モーダル、すべての画面に戻る導線
- 進捗は「現在値と目標値」を必ず並べて示す（円形ゲージ単独を使わない）
- ニールセンの10ヒューリスティックスを画面レビューの共通言語とする

## Colors

> 出典は要件定義書 2-2「配色・カラーパレット」および 3-1「全体（色構成）」。コントラスト比は本ドキュメント作成時にsRGB相対輝度で実測した値。

### 基本方針

加齢による色覚の変化は、水晶体の黄変、コントラスト感度の低下、光のまぶしさへの感度増加として現れる。したがって配色の設計では次の3点を守る。

1. **色数を絞る。** テーマカラーとサブカラーの2色を決め、その2色に濃淡をつけて全ページを構成する。強調色は色相の合う数色に留める。機能ごとに色を割り当てると、アクセントカラーとプライマリカラーの区別がつかなくなり、一貫性のない印象になる。
2. **色だけに意味を持たせない。** 状態・種別・エラーは色に加えて、アイコン・ラベル・枠線の太さのいずれかで二重に伝える。色覚多様性への配慮であると同時に、コントラスト感度が落ちた目に対する冗長化でもある。
3. **コントラスト比を数値で守る。** 本文4.5対1以上、大きな文字・太字は3対1以上が最低基準。アクションボタンなど重要な要素は7対1以上。本システムは全テキストトークンで7対1以上を既定線として設計している。

### Primary & Accent

- **Primary 藍** ({colors.primary}): 主要アクション、選択状態、リンク、アクティブなナビゲーション。白背景に対して10.65対1。白文字を載せても10.65対1。
- **Primary Pressed** ({colors.primary-pressed}): 押下時。白文字で14.06対1。
- **Primary Soft** ({colors.primary-soft}): 選択済みの行やタブの淡い塗り。{colors.primary}のテキストを載せて8.93対1。
- **Accent 柿色** ({colors.accent}): 強調色。1画面につき1箇所を原則とし、いま最も押してほしい要素にだけ使う。白背景7.92対1、白文字7.92対1。
- **Accent Pressed** ({colors.accent-pressed}): 押下時。白文字11.16対1。
- **Accent Soft** ({colors.accent-soft}): 「使い方」ボタンやヒントの背景。{colors.accent}のテキストを載せて7.08対1。

### Semantic

- **Success** ({colors.semantic-success}): 達成・完了・記録済み。白背景8.05対1。ソフト面{colors.semantic-success-soft}上で7.0対1。
- **Warning** ({colors.semantic-warning}): 未入力・期限接近。白背景8.6対1。ソフト面{colors.semantic-warning-soft}上で7.62対1。
- **Error** ({colors.semantic-error}): 入力エラー、失敗、退会など不可逆操作。白背景8.2対1。ソフト面{colors.semantic-error-soft}上で7.0対1。

いずれも色単独では使わず、必ずアイコンと文言をともなう。緑と赤の対比だけで成否を表す設計は禁止。

### Surface

- **Canvas** ({colors.canvas}): カード、入力欄、モーダルなど前面の面。
- **Surface** ({colors.surface}): 画面全体の地。純白を避けた生成りで、まぶしさを抑えつつカードとの階層を作る。
- **Surface Sunken** ({colors.surface-sunken}): プログレスバーのトラック、無効状態の塗り、区切り帯。
- **Surface Character** ({colors.surface-character}): キャラクター育成パネルなどゲーミフィケーション領域の背景。{colors.ink}を載せて16.37対1。
- **Hairline** ({colors.hairline}): カードの輪郭、区切り線。
- **Hairline Strong** ({colors.hairline-strong}): 入力欄の枠線、押せる要素の輪郭。白背景3.43対1でWCAG 1.4.11（非テキスト3対1）を満たす。

### Text

- **Ink** ({colors.ink}): 本文と見出しの既定色。白背景17.39対1、{colors.surface}上15.69対1。
- **Ink Secondary** ({colors.ink-secondary}): ラベル、補足見出し。白背景10.01対1。
- **Ink Muted** ({colors.ink-muted}): 日付、単位、注釈。白背景7.89対1、{colors.surface}上7.12対1。**これより薄い文字色を新設しない。**
- **Disabled Ink** ({colors.disabled-ink}): 無効状態のみ。{colors.disabled-bg}上で2.8対1と基準を下回るため、無効状態は色だけでなく枠線と文言（「〇〇を入力すると押せます」）で必ず補足する。

### コントラスト早見表

| 用途 | 前景 | 背景 | 比 | 判定 |
|---|---|---|---|---|
| 本文 | {colors.ink} | {colors.canvas} | 17.39 | AAA |
| 本文 | {colors.ink} | {colors.surface} | 15.69 | AAA |
| 注釈 | {colors.ink-muted} | {colors.surface} | 7.12 | AAA |
| 主要ボタン | {colors.on-primary} | {colors.primary} | 10.65 | AAA |
| 強調ボタン | {colors.on-accent} | {colors.accent} | 7.92 | AAA |
| エラー文言 | {colors.semantic-error} | {colors.semantic-error-soft} | 7.00 | AAA |
| 入力欄の枠 | {colors.hairline-strong} | {colors.canvas} | 3.43 | 非テキストAA |

## Typography

> 出典は要件定義書 2-1「タイポグラフィー」および 3-1「全体（書体）」。

### Font Family

- **UI Rounded**: 丸ゴシック系（`M PLUS Rounded 1c` 相当）。ボタン、見出し、ラベル、本文の既定。角の丸みが親しみやすさを生み、警戒感を下げる。Webフォントとして埋め込むことで、端末依存の表示差をなくす。
- **UD Gothic**: ユニバーサルデザインフォント（`BIZ UDPGothic` 相当）。利用規約、個人情報の同意文、記事など、読み続ける長文に用いる。濁点・半濁点や similar な字形の判別性が高い。

2書体の使い分けは「操作するもの＝UI Rounded／読むもの＝UD Gothic」で固定する。それ以外の書体を追加しない。

### Hierarchy

| トークン | サイズ | 太さ | 行の高さ | 用途 |
|---|---|---|---|---|
| `{typography.numeric-hero}` | 40px | 700 | 1.2 | 歩数など主役の数値 |
| `{typography.display}` | 32px | 700 | 1.4 | 画面タイトル |
| `{typography.heading-1}` | 28px | 700 | 1.4 | セクション見出し |
| `{typography.heading-2}` | 24px | 700 | 1.5 | カード見出し、モーダルタイトル |
| `{typography.heading-3}` | 20px | 700 | 1.5 | 小見出し |
| `{typography.body-lg}` | 20px | 400 | 1.7 | **本文の既定** |
| `{typography.body-md}` | 18px | 400 | 1.7 | 本文の下限 |
| `{typography.body-reading}` | 18px | 400 | 1.8 | 長文（UD Gothic） |
| `{typography.caption}` | 16px | 400 | 1.6 | 注釈の下限 |
| `{typography.label}` | 18px | 700 | 1.4 | 入力欄のラベル |
| `{typography.icon-label}` | 16px | 700 | 1.3 | アイコンに添えるラベル |
| `{typography.button-lg}` | 22px | 700 | 1.3 | 主要CTA |
| `{typography.button-md}` | 20px | 700 | 1.3 | 副次ボタン |

### Principles

- **16pxを絶対下限とする。** レビューでは投稿本文や動画まわりのフォントサイズが14pxを切り、「かなり読みづらい」と指摘された。16px未満の文字を新設しない。
- **本文の既定は20px。** ガイドラインの推奨帯（18〜24px）の中央付近を既定にし、18pxは情報密度がどうしても必要な箇所の例外扱いとする。
- **行の高さは150〜200%の範囲。** 本システムは本文170%、長文180%を採る。
- **指定単位はremまたはem。** pxで固定すると端末のフォントサイズ設定が効かない。
- **200%拡大で情報が失われないこと**（WCAG 2.1 / 1.4.4）。折り返しで縦に伸びるのは可、横スクロールの発生は不可、テキストの切り詰めも不可。
- **Light・ExtraLightのウェイトを使わない。** 細い字画はコントラスト感度が落ちた目には消えて見える。最軽量は400。
- **和文の禁則と改行位置に気を配る。** 見出しは意味の切れ目で改行し、単語の途中で折り返さない。

## Layout

### Spacing System

4pxを基準単位とし、{spacing.xxs}から{spacing.section-lg}までのスケールを用いる。高齢者向けでは「詰める」方向の調整をしない。迷ったら広い方を選ぶ。

- カード内側の余白: {spacing.xl}
- カード同士の間隔: {spacing.md}
- セクション間: {spacing.section}
- **隣接するタップ対象の間隔: {spacing.target-gap}（16px）を下限とする**

### Grid & Container

- スマートフォン単一カラムを基本とする。多カラムの並置をしない。
- 画面左右の余白: {spacing.md}（狭幅端末）〜 {spacing.lg}
- コンテンツ最大幅: {sizing.content-max}（600px）。タブレットでも横に広げず中央に置く。
- 1行の文字数は和文で25〜35文字程度に収める。

### 余白の考え方

ゲシュタルト心理学の近接の法則により、物理的に近いものは同じグループとして認識される。逆に言えば、余白の設計を誤ると無関係な要素が一つのまとまりに見える。ラベルと入力欄の距離（{spacing.xs}）は、その入力欄と次の項目の距離（{spacing.xl}）よりはっきり近くする。この「内側は近く、外側は遠く」の差を2倍以上つけることをルールとする。

## Shapes

### Border Radius Scale

| トークン | 値 | 用途 |
|---|---|---|
| `{rounded.sm}` | 8px | チップ、小さなバッジ |
| `{rounded.md}` | 12px | 入力欄、アラート |
| `{rounded.lg}` | 16px | ボタン、選択行 |
| `{rounded.xl}` | 24px | カード、アイコンタイル |
| `{rounded.xxl}` | 32px | モーダル、キャラクターパネル |
| `{rounded.full}` | 999px | プログレスバー、丸型の「使い方」ボタン |

16px以上の角丸は柔らかく親しみやすい印象を与え、角丸が小さくなるほどシャープで堅い印象になる。押せる要素には{rounded.lg}以上を用い、警戒感を下げる。ただし丸めすぎて入力欄がボタンに見えることがないよう、入力欄は{rounded.md}に留めて役割の差を形状で示す。

### Elevation

影は装飾ではなく「押せること」の手がかりとして使う。J.J.ギブソンのアフォーダンス理論に基づき、ボタンは見た瞬間にクリック可能とわかる必要がある。

- **押せる要素**: 塗り＋2px以上の枠線、または `0 2px 0 {colors.primary-pressed}` 相当の実体のある影。ぼやけた薄い影だけで押せることを表さない。
- **押せない面（カード）**: 影を使わず1pxの{colors.hairline}で輪郭を示す。カードとボタンの見分けがつかなくなる状態を避ける。
- **モーダル**: 背景に `rgba(27, 26, 24, 0.6)` のスクリムを敷き、下層が操作対象でないことを明示する。

## Components

> ホバー状態は定義しない。主たる利用環境がタッチ端末であり、ホバーに依存した情報開示は成立しない。押下（pressed）とフォーカスの2状態を必ず定義する。

### Buttons

**`button-primary`** — 画面の主たるアクション。1画面に1つ。
- 背景 `{colors.primary}`、文字 `{colors.on-primary}`、タイポ `{typography.button-lg}`、角丸 `{rounded.lg}`、最小高さ `{sizing.target-primary}`（64px）、パディング `16px 24px`。
- 押下時は `{colors.primary-pressed}`。
- 無効時は `button-primary-disabled`（{colors.disabled-bg}＋{colors.hairline}の枠線）。**無効の理由を必ず直下に文言で示す。**
- 幅は画面幅いっぱい（左右余白を除く）を既定とする。

**`button-accent`** — いま最も押してほしい1箇所。オンボーディングの「はじめる」、当日の記録など。
- 背景 `{colors.accent}`、文字 `{colors.on-accent}`、その他は `button-primary` に同じ。
- {colors.primary}のボタンと同一画面に並べる場合、意味の優劣が明確なときに限る。

**`button-secondary`** — 副次的な選択肢。
- 背景 `{colors.canvas}`、文字 `{colors.primary}`、枠線 `2px solid {colors.primary}`、角丸 `{rounded.lg}`、最小高さ `{sizing.target-default}`。

**`button-back`** — 「もどる」「やりなおす」。
- 背景 `{colors.surface-sunken}`、文字 `{colors.ink}`、枠線 `2px solid {colors.hairline-strong}`。
- **「つぎへ」と「もどる」は必ず配色を変え、位置も固定する。** 進む＝右または下、戻る＝左または上で全画面統一。

**`button-destructive`** — 退会、削除など取り消せない操作。
- 背景 `{colors.semantic-error}`、文字 `{colors.on-dark}`。必ず `modal-confirm` を経由する。

**ボタン全般のルール**
- タップ領域は最小44×44px（WCAG 2.1 / 2.5.5）。本システムの既定は56px、主要CTAは64px。
- ラベルは動詞で、何が起きるかを書く。「送信」ではなく「きろくする」。同じ操作は全画面で同じ語を使う。
- 文言は日常語にする。システム由来の用語を画面に出さない。

### Icons

- **アイコン単独で機能を表さない。必ずラベルを添える。** レビューでは、見慣れないホームボタンやチェックインのアイコンが初期学習コストを押し上げていると指摘された。
- 具体的で意味的距離の近い図案を選ぶ。抽象的な図形や過度な装飾を避ける。
- 線の太さ・角の丸み・サイズ・色をシステム全体で統一する。線は2.5px相当以上。
- **同じ意味の操作には常に同じアイコンを使う。** 一度学習すれば別画面でも通用する状態を作る。
- サイズは `{sizing.icon-sm}`（24px・行内）、`{sizing.icon-md}`（32px・タブバー）、`{sizing.icon-lg}`（40px・機能タイル）の3段階のみ。

**`icon-tile`** — ホーム画面の機能入口。
- 背景 `{colors.canvas}`、角丸 `{rounded.xl}`、最小高さ88px、枠線 `2px solid {colors.hairline}`、アイコン `{sizing.icon-lg}`＋ラベル `{typography.icon-label}`。
- 主要機能はすべて同一階層に並列で置く。特定の機能だけ隅に独立配置しない。

### Inputs & Forms

**`input-text`**
- 背景 `{colors.canvas}`、文字 `{typography.body-lg}`、枠線 `2px solid {colors.hairline-strong}`、角丸 `{rounded.md}`、最小高さ64px、パディング16px。
- **ラベルは入力欄の外・上に常時表示する**（`input-label`）。プレースホルダーだけでラベルを兼ねさせない。入力を始めた瞬間に何の欄か分からなくなる。
- 入力形式の例を欄の下に注釈で置く（例「1950年4月2日 → 19500402」）。
- 数値入力では端末の数字キーボードを呼び出す。
- フォーカス時は `input-text-focus`（{colors.primary}の枠線＋3pxのフォーカスリング）。
- エラー時は `input-text-error`（{colors.semantic-error}の枠線＋{colors.semantic-error-soft}の塗り）に加え、欄の直下に何をどう直すかを1文で示す。エラーは画面上部にまとめず、該当欄のそばに出す。

**`choice-row`** — チェックボックス・ラジオボタン。
- 行全体をタップ領域にする。最小高さ56px、コントロール自体は32px。
- 選択時は `choice-row-selected`（{colors.primary-soft}の塗り＋3pxの{colors.primary}枠線）。**色だけでなく枠線の太さとチェック記号で三重に示す。**

**フォーム設計のルール**
- 1画面1問を基本とする。長いフォームは分割し、進捗インジケーターを常時表示する。
- 必須／任意は記号ではなく「必須」「任意」の文字で示す。
- 同意を求める前に、何のアプリで何のために情報を使うのかの説明を置く。**説明→理解→同意の順序を崩さない。**
- 長い規約は読了（最後までスクロール）してから同意ボタンが押せる状態にする。
- パスワードや会員番号は**コピー可能にする**。退会や再ログインの場面で手入力を強いない。
- 入力途中の内容は画面遷移をまたいで保持する。戻って直せることを前提にする。

### Lists & Cards

**`card-base`** — 標準のコンテンツカード。背景 `{colors.canvas}`、角丸 `{rounded.xl}`、パディング `{spacing.xl}`、枠線 `1px solid {colors.hairline}`。

**`list-row`** — 履歴や一覧の1行。最小高さ72px、`{typography.body-lg}`、区切りは1pxの{colors.hairline}。
- 1行に詰め込む情報は3要素まで（主題・値・日付）。
- 押せる行には右端に矢印アイコンを置き、押せない行と区別する。

**`card-character`** — キャラクター育成などゲーミフィケーション領域。背景 `{colors.surface-character}`、角丸 `{rounded.xxl}`。

### Navigation

- **主要機能はすべてタブバーに並列で置く。** 隠しメニューや独自のホームボタンで開くメニューにしない。レビューでは、見慣れないホームボタンでメニューが開くUIが認知的負荷を高め、さらにメニュー展開中に上部左右のアイコンがタップできなくなる問題が指摘された。**メニューを開いたときに他の要素が反応しなくなる設計をしない。**
- `tab-bar-item`: 最小高さ72px、アイコン `{sizing.icon-md}`＋ラベル `{typography.icon-label}`。項目は5つまで。
- `tab-bar-item-active`: {colors.primary}の文字＋{colors.primary-soft}の塗り＋4pxのインジケーター。
- すべての下層画面に「もどる」を置く。端末のジェスチャーだけに依存しない。
- 画面タイトルを常時表示し、いま自分がどこにいるかを明示する。

### Feedback & Status

**`progress-bar`** — 歩数、レベル、入力ステップ。
- トラック `{colors.surface-sunken}`、塗り `{colors.accent}`、高さ20px、角丸 `{rounded.full}`。
- **現在値と目標値を必ず数字で併記する**（例「4,200歩 / 6,000歩」）。円形ゲージ単独では目標値との進捗が読み取れない、という指摘への対応。
- **1区切りを短くする。** 次の達成までの道のりが長いインジケーターは達成感を得にくく、習慣化の障壁になる。日次・週次など短い単位で必ず1回は満たせる設計にする。
- レベルや段階を表す場合は、必要ポイント数と全体の中での位置づけを言葉で説明する。

**`alert-error` / `alert-success`**
- 何が起きたか、次に何をすればよいかを1文ずつ、計2文以内で書く。原因の説明で終わらせない。
- アイコン＋色＋文言の三重表現。

**状態の可視化**
- 保存・送信・通信中は必ず進行状態を出す。無反応の時間を作らない。
- 記録が完了したら、完了した事実を画面上に残す（「今日の分は記録済みです」）。

### Onboarding & Help

- 初回起動時にチュートリアルを置き、主要機能が何をするものかを説明する。特に、キャラクターの表情変化のように解釈の余地があるものは、意味を先に伝える。**理由の分からない否定的な表現（怒っている表情など）を説明なしに出さない。**
- **`help-button`（「つかいかた」）をホーム画面に常設する。** アイコンと名称だけでは用途の分からない機能は、押してみるまで分からず試行錯誤を強いる。いつでも説明に戻れる導線を用意する。
- キャラクターやシステムが行動を促すときは、その機能がどこにあるかを同時に示す。促すだけで場所を示さないと、探索の失敗体験になる。
- チュートリアルはいつでも再表示できるようにする。1回きりにしない。

### Modals & Confirmation

**`modal-confirm`**
- 背景 `{colors.canvas}`、角丸 `{rounded.xxl}`、パディング `{spacing.xxl}`、スクリム `rgba(27, 26, 24, 0.6)`。
- タイトルは `{typography.heading-2}`、本文は `{typography.body-lg}`。
- ボタンは縦積み。肯定と否定を横に並べると押し間違える。
- ボタン文言は「はい／いいえ」ではなく操作名を書く（「このキャラクターにする」「えらびなおす」）。
- **後から変更できない選択の前には必ず挟む。** キャラクター選択のように取り消し導線のない確定操作は、誤操作が大きな不満につながる。

### Gamification

ゲーミフィケーションの導入は継続率の向上に寄与することが示されている。ただし機能性・信頼性の階層が満たされた上に乗せるものであり、可読性やタップ精度を犠牲にしてまで演出を優先しない。

- ポイント獲得の条件と、次の段階までに必要な量を常に数字で示す。
- キャラクターは `card-character` の面に置き、背景を与えて世界観の中に配置する。背景のない状態はキャラクターが浮いて見え、没入感を損なう。
- 演出のアニメーションは200ms前後に収め、`prefers-reduced-motion` を尊重する。
- 報酬の獲得は必ず画面上の変化として見せる。音や振動だけに依存しない。

## ヒューリスティック評価チェックリスト

画面レビューはヤコブ・ニールセンの10項目に沿って行う。各画面につき以下を確認する。

| # | 観点 | 本システムでの確認事項 |
|---|---|---|
| 1 | システムステータスの可視化 | 現在値と目標値が数字で見えるか。処理中の状態が出るか。完了が画面に残るか |
| 2 | システムと現実世界の一致 | 画面の言葉が日常語か。アイコンが具体的か。理由の分からない演出がないか |
| 3 | ユーザーのコントロールと自由度 | 「もどる」があるか。やり直せるか。入力内容が保持されるか |
| 4 | 一貫性と標準 | 共通パーツのサイズ・形・挙動が定義通りか。見慣れた操作から外れていないか |
| 5 | エラーの防止 | 不可逆操作に確認モーダルがあるか。押せない要素が生まれていないか |
| 6 | 想起よりも認識 | アイコンにラベルがあるか。機能の目的が画面上に書かれているか |
| 7 | 柔軟性と使いやすさ | 文字サイズ変更・拡大に耐えるか。習熟度の違う人が同じ導線で使えるか |
| 8 | 美的でミニマルなデザイン | 1画面の情報量が絞られているか。装飾が可読性を下げていないか |
| 9 | エラーの認識・診断・回復 | エラーが該当箇所のそばに出るか。直し方が書かれているか |
| 10 | ヘルプとドキュメント | 「つかいかた」に到達できるか。チュートリアルを再表示できるか |

## Do's and Don'ts

### Do
- 本文は`{typography.body-lg}`（20px）を既定にし、下限を18pxとする
- テキストのコントラスト比は7対1以上を目標線にする
- 主役色は{colors.primary}、強調色は{colors.accent}の2色に絞り、濃淡で展開する
- アイコンには必ず`{typography.icon-label}`のラベルを添える
- 押せる要素には2px以上の枠線または実体のある影を与え、押せることを形で示す
- タップ領域は56px以上、主要CTAは64px、隣接ターゲット間は16px以上空ける
- 進捗は現在値と目標値を並べ、1区切りを短くする
- 「つぎへ」と「もどる」は配色と位置を全画面で固定する
- 不可逆な操作の前に`modal-confirm`を挟み、ボタンは縦積みにする
- 同意を求める前に、何のための情報かを説明する
- 入力欄のラベルは欄の外に常時表示する
- ホーム画面に「つかいかた」を常設する
- 指定単位はremとし、200%拡大で情報が失われないことを確認する

### Don't
- 16px未満の文字を使わない
- Light・ExtraLightのウェイトを使わない
- 機能ごとにテーマカラーを増やさない。色が増えるほど全体が雑多になる
- 色だけで状態や種別を表さない
- ラベルのないアイコンを置かない。抽象的・装飾的な図案を使わない
- 独自のホームボタンや隠しメニューに主要機能を格納しない
- メニューを開いたときに他の要素をタップ不能にしない
- 目標値のない円形ゲージだけで進捗を示さない
- プレースホルダーにラベルを兼ねさせない
- パスワードや会員番号をコピー不可にしない
- ホバーで初めて現れる情報を作らない
- 確認ボタンを横並びにしない
- 理由の説明がないまま否定的な演出（怒った表情など）を出さない

## Responsive Behavior & Accessibility

### Breakpoints

| 名称 | 幅 | 主な変化 |
|---|---|---|
| 狭幅スマートフォン | < 360px | 左右余白{spacing.md}。機能タイルは2列。数値は`{typography.heading-1}`に縮小 |
| 標準スマートフォン | 360 – 429px | 基準設計。機能タイル2列、左右余白{spacing.md} |
| 大画面スマートフォン | 430 – 767px | 左右余白{spacing.lg}。タイル2列を維持し、要素を大きくする |
| タブレット以上 | ≥ 768px | コンテンツ最大幅{sizing.content-max}で中央寄せ。**横に広げて多カラム化しない** |

タブレットで列数を増やさないのは、同じ操作手順が端末をまたいで変わらないようにするため。学習した操作がそのまま通用する状態を優先する。

### Touch Targets
- 最小 `{sizing.target-min}`（44×44px、WCAG 2.1 / 2.5.5）
- 既定 `{sizing.target-default}`（56px）
- 主要CTA `{sizing.target-primary}`（64px）
- 隣接するタップ対象の間隔 `{spacing.target-gap}`（16px）以上
- 画面端から8px以内にタップ対象を置かない（端末を握る手による誤タップを避ける）

### Text Scaling
- 端末のフォントサイズ設定に追従する（rem指定）
- 200%拡大時：縦に伸びるのは可、横スクロールの発生は不可、切り詰めは不可
- 拡大時にボタン内の文字が折り返す前提でボタンの高さを可変にする

### その他のアクセシビリティ要件
- フォーカスリング `{components.focus-ring}`（3pxの{colors.focus-ring}＋2pxオフセット）をすべての操作要素に付与する
- スクリーンリーダー向けにアイコンボタンへラベルを付与する（視覚ラベルがある場合はそれと同一文言）
- `prefers-reduced-motion` を尊重し、演出アニメーションを無効化できるようにする
- 端末の縦向き・横向きの双方で操作可能にする
- 色覚多様性のシミュレーション（P型・D型）で状態の判別が保たれることを確認する

## Iteration Guide

1. 一度に1コンポーネントずつ扱う
2. 変更は必ずトークン名で参照する。生の値を直接書かない
3. 編集後に `npx @google/design.md lint DESIGN.md` を実行する
4. 新しい状態はバリアントとして `components:` に別エントリで追加する
5. 本文の既定は `{typography.body-lg}`。18px未満のトークンを新設しない
6. 色を追加する前に、既存の {colors.primary} / {colors.accent} の濃淡で表現できないかを検討する
7. 新しい色を追加する場合は、白背景および想定する塗り面に対するコントラスト比を実測し、コントラスト早見表に追記する
8. 押せる要素には {rounded.lg} 以上、入力欄には {rounded.md} を用い、形状で役割を区別する
9. 画面を1つ仕上げるたびに、上記ヒューリスティック評価チェックリストの10項目を通す

## Known Gaps

- ダークモードのトークンは未定義。まぶしさ低減の観点で有効な可能性があるが、高齢者における反転表示の可読性は検証が必要
- 書体は `M PLUS Rounded 1c` および `BIZ UDPGothic` を想定した指定であり、実プロジェクトのライセンス条件とファイルサイズに応じて再検討の余地がある
- 音声・触覚フィードバックの仕様は未定義。難聴を伴う利用者への配慮として別途検討が必要
- アニメーションの詳細な時間・イージングは未定義。200ms前後・ease-outを暫定の目安とする
- 元となった要件定義書はFigmaファイル（https://www.figma.com/community/file/1614087627830008213 ）を併せて公開しており、実際の色値・図版はそちらの確認が望ましい。本ドキュメントの具体的な色値は、同書が示す数値基準（コントラスト比、文字サイズ、タップ領域）を満たすよう本ドキュメントで独自に設計したもの
- 通知・リマインダーの文面設計、ソーシャルサポート機能のUIは本書の対象外
