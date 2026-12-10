# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "usage")
os.makedirs(OUT, exist_ok=True)

FONTS = {
    "KR": "C:/Windows/Fonts/NotoSansKR-VF.ttf",
    "JP": "C:/Windows/Fonts/YuGothR.ttc",
    "EN": "C:/Windows/Fonts/arial.ttf",
}

W, H = 760, 1080
PAD = 48
HEADER_H = 110
STEP_H = 150

ACCENT = {
    "KR": (230, 57, 70),
    "JP": (37, 99, 235),
    "GLOBAL": (16, 185, 129),
    "AUTO": (99, 102, 241),
    "CREA": (245, 158, 11),
}

def load_font(lang, size):
    path = FONTS["KR" if lang == "KR" else "JP" if lang == "JP" else "EN"]
    return ImageFont.truetype(path, size)

def wrap(draw, text, font, max_w):
    lines = []
    for para in text.split("\n"):
        cur = ""
        for ch in para:
            test = cur + ch
            if draw.textlength(test, font=font) <= max_w:
                cur = test
            else:
                if cur:
                    lines.append(cur)
                cur = ch
        if cur:
            lines.append(cur)
    return lines

def draw_guide(filename, title, steps, lang, accent):
    img = Image.new("RGB", (W, H), (250, 250, 252))
    d = ImageDraw.Draw(img)
    # header
    d.rectangle([(0, 0), (W, HEADER_H)], fill=accent)
    title_font = load_font(lang, 34)
    d.text((PAD, HEADER_H // 2), title, font=title_font, fill=(255, 255, 255), anchor="lm")
    # subtitle
    sub_font = load_font(lang, 18)
    sub = {"KR": "쿠폰 사용 방법 단계별 가이드", "JP": "クーポン利用のステップガイド", "GLOBAL": "Step-by-step coupon guide"}.get(lang, "Step-by-step coupon guide")
    d.text((PAD, HEADER_H + 28), sub, font=sub_font, fill=(90, 90, 100), anchor="lm")

    y = HEADER_H + 70
    step_font = load_font(lang, 22)
    num_font = load_font("EN", 26)
    line_color = (200, 200, 210)
    text_max = W - PAD * 2 - 70
    for i, step in enumerate(steps, 1):
        # vertical connector
        if i < len(steps):
            d.line([(PAD + 28, y + 56), (PAD + 28, y + STEP_H - 10)], fill=line_color, width=3)
        # circle badge
        cx, cy = PAD + 28, y + 28
        r = 28
        d.ellipse([(cx - r, cy - r), (cx + r, cy + r)], fill=accent)
        d.text((cx, cy), str(i), font=num_font, fill=(255, 255, 255), anchor="mm")
        # text
        lines = wrap(d, step, step_font, text_max)
        ty = y + 8
        for ln in lines:
            d.text((PAD + 70, ty), ln, font=step_font, fill=(40, 40, 50), anchor="la")
            ty += 30
        # small arrow icon on right
        ax = W - PAD - 10
        ay = y + 28
        d.polygon([(ax - 8, ay - 6), (ax + 6, ay), (ax - 8, ay + 6)], fill=accent)
        y += STEP_H

    # footer
    foot_font = load_font(lang, 16)
    d.text((W // 2, H - 40), {"KR": "sajujp 쿠폰 스토어", "JP": "sajujp クーポンストア", "GLOBAL": "sajujp Coupon Store"}.get(lang, "sajujp Coupon Store"),
           font=foot_font, fill=(150, 150, 160), anchor="mm")

    out_path = os.path.join(OUT, filename)
    img.save(out_path, "WEBP", quality=88)
    print("saved", out_path)

KR_STEPS = [
    "쿠폰 조건(최소 구매금액, 유효기간, 대상 상품)을 확인합니다.",
    "'할인코드 복사' 버튼으로 코드를 복사합니다.",
    "프로모션 페이지로 이동합니다.",
    "상품/항공/호텔을 선택해 예약·구매 페이지로 진행합니다.",
    "결제 단계의 쿠폰 입력란에 코드를 붙여넣고 '적용'을 누릅니다.",
    "할인 금액이 반영된 것을 확인한 뒤 결제를 완료합니다.",
]
JP_STEPS = [
    "クーポン条件（最低購入額・有効期限・対象商品）を確認します。",
    "「コードをコピー」ボタンでコードをコピーします。",
    "プロモーションページへ移動します。",
    "商品/航空券/ホテルを選択し予約・購入ページへ進みます。",
    "決済画面のクーポン入力欄にコードを貼り付け「適用」を押します。",
    "割引金額が反映されたことを確認してから決済を完了します。",
]
GLOBAL_STEPS = [
    "Check coupon conditions (min purchase, validity, eligible items).",
    "Copy the code with the 'Copy Code' button.",
    "Go to the promotion page.",
    "Select your product/flight/hotel and proceed to booking.",
    "Paste the code in the coupon field at checkout and click Apply.",
    "Confirm the discount and complete payment.",
]
AUTO_STEPS = [
    "プロモーションページへ移動します。",
    "条件（有効期限・対象商品）を確認します。",
    "希望のレストランを選んで予約します。",
    "割引は自動適用または決済時に反映されます。",
    "予約内容を確認して確定します。",
]
CREA_STEPS = [
    "프로모션 페이지로 이동합니다.",
    "조건(유효기간, 대상 상품)을 확인합니다.",
    "원하는 체험/투어를 선택해 예약합니다.",
    "캐시백은 자동 적용 또는 결제 시 반영됩니다.",
    "예약 내용을 확인하고 완료합니다.",
]

draw_guide("guide-kr.webp", "쿠폰 사용 방법", KR_STEPS, "KR", ACCENT["KR"])
draw_guide("guide-jp.webp", "クーポンの使い方", JP_STEPS, "JP", ACCENT["JP"])
draw_guide("guide-global.webp", "How to Use Coupons", GLOBAL_STEPS, "GLOBAL", ACCENT["GLOBAL"])
draw_guide("autoreverse-guide.webp", "AutoReserve 使い方", AUTO_STEPS, "JP", ACCENT["AUTO"])
draw_guide("creatrip-guide.webp", "Creatrip 사용 방법", CREA_STEPS, "KR", ACCENT["CREA"])
print("done")
