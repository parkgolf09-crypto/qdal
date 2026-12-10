import json

path = "affiliate-data/dealstore-data.json"
with open(path, encoding="utf-8") as f:
    data = json.load(f)

new_jp = [
  {"id":"jp-booking-jp","type":"deal","platform":"Booking.com","title":"Booking.com 日本・海外ホテル検索","description":"日本・海外のホテルを最安値で検索・予約。無料キャンセル多数。","code":None,"min_purchase":"なし","discount":"3~6%","valid_until":"2026-12-31","affiliate_url":"https://www.booking.com/index.html?aid=7864295","button_label":"ホテルを検索","country":"JP","rank":8},
  {"id":"jp-agoda-jp","type":"deal","platform":"Agoda","title":"Agoda アジアホテル最大7%割引","description":"アジアのホテル予約で最大7%割引。","code":None,"min_purchase":"なし","discount":"最大7%","valid_until":"2026-12-31","affiliate_url":"https://www.agoda.com/?cid=7538034","button_label":"ホテルを検索","country":"JP","rank":9},
  {"id":"jp-getyourguide-jp","type":"deal","platform":"GetYourGuide","title":"GetYourGuide 日本・海外ツアー60日Cookie","description":"日本・海外ツアー・アクティビティ予約で6~8%キャッシュバック。","code":None,"min_purchase":"なし","discount":"6~8%","valid_until":"2026-12-31","affiliate_url":"https://gyg.me/YUiEuOLJ","button_label":"ツアーを探す","country":"JP","rank":10},
  {"id":"jp-viator-jp","type":"deal","platform":"Viator","title":"Viator 体験・ツアー8%還元","description":"世界中の体験・ツアーを予約で8%還元。","code":None,"min_purchase":"なし","discount":"8%","valid_until":"2026-12-31","affiliate_url":"https://www.viator.com/?pid=P00305607","button_label":"体験を探す","country":"JP","rank":11},
  {"id":"jp-ebay-jp","type":"deal","platform":"eBay","title":"eBay 日本配送可能商品特価","description":"日本配送可能な中古・特価商品を検索。","code":None,"min_purchase":"なし","discount":"-","valid_until":"2026-12-31","affiliate_url":"https://www.ebay.com/?campid=5339267888","button_label":"eBayで見る","country":"JP","rank":12},
  {"id":"jp-klook-jp-pass","type":"coupon","platform":"Klook","title":"Klook 日本交通パス・USJチケット割引","description":"日本交通パス・USJチケットが最大16,000円割引。","code":"KLOOKJP","min_purchase":"50,000円以上","discount":"最大16,000円","valid_until":"2026-12-31","affiliate_url":"https://www.klook.com/ja/?aid=119996","button_label":"プロモーションページへ","country":"JP","rank":13},
]
new_kr = [
  {"id":"kr-booking-kr","type":"deal","platform":"Booking.com","title":"Booking.com 한국·해외 호텔 검색","description":"한국·해외 호텔을 최저가로 검색·예약. 무료 취소 다수.","code":None,"min_purchase":"없음","discount":"3~6%","valid_until":"2026-12-31","affiliate_url":"https://www.booking.com/index.html?aid=7864295","button_label":"호텔 검색","country":"KR","rank":8},
  {"id":"kr-agoda-kr","type":"deal","platform":"Agoda","title":"Agoda 아시아 호텔 최대7% 할인","description":"아시아 호텔 예약 시 최대 7% 할인.","code":None,"min_purchase":"없음","discount":"최대7%","valid_until":"2026-12-31","affiliate_url":"https://www.agoda.com/?cid=7538034","button_label":"호텔 검색","country":"KR","rank":9},
  {"id":"kr-getyourguide-kr","type":"deal","platform":"GetYourGuide","title":"GetYourGuide 투어 60일 Cookie","description":"해외 투어·액티비티 예약 시 6~8% 캐시백 (60일 쿠키).","code":None,"min_purchase":"없음","discount":"6~8%","valid_until":"2026-12-31","affiliate_url":"https://gyg.me/YUiEuOLJ","button_label":"투어 찾기","country":"KR","rank":10},
  {"id":"kr-viator-kr","type":"deal","platform":"Viator","title":"Viator 체험 8% 환급","description":"전 세계 체험·투어 예약 시 8% 환급.","code":None,"min_purchase":"없음","discount":"8%","valid_until":"2026-12-31","affiliate_url":"https://www.viator.com/?pid=P00305607","button_label":"체험 찾기","country":"KR","rank":11},
  {"id":"kr-ebay-kr","type":"deal","platform":"eBay","title":"eBay 한국 배송 가능 상품 특가","description":"한국 배송 가능한 중고·특가 상품 검색.","code":None,"min_purchase":"없음","discount":"-","valid_until":"2026-12-31","affiliate_url":"https://www.ebay.com/?campid=5339267888","button_label":"eBay에서 보기","country":"KR","rank":12},
  {"id":"kr-klook-kr-attractions","type":"coupon","platform":"Klook","title":"클룩 12월 전상품 할인코드","description":"클룩 전 상품 구매 금액별 2천원~7천원 할인.","code":"클룩할인267000","min_purchase":"200,000원 이상","discount":"7,000원","valid_until":"2026-12-31","affiliate_url":"https://www.klook.com/ko/?aid=119996","button_label":"할인코드 복사","country":"KR","rank":13},
]
new_gl = [
  {"id":"gl-agoda","type":"deal","platform":"Agoda","title":"Agoda Global Hotels up to 7% Off","description":"Hotels worldwide with up to 7% discount.","code":None,"min_purchase":"None","discount":"Up to 7%","valid_until":"2026-12-31","affiliate_url":"https://www.agoda.com/?cid=7538034","button_label":"Search Hotels","country":"GLOBAL","rank":7},
  {"id":"gl-ebay","type":"deal","platform":"eBay","title":"eBay Global Deals & Refurbished","description":"Global deals, refurbished and used items.","code":None,"min_purchase":"None","discount":"-","valid_until":"2026-12-31","affiliate_url":"https://www.ebay.com/?campid=5339267888","button_label":"Shop eBay","country":"GLOBAL","rank":8},
  {"id":"gl-amazon-us","type":"deal","platform":"Amazon US","title":"Amazon US Travel Gear & eSIM","description":"Travel gear, luggage and eSIM with up to 30% off.","code":None,"min_purchase":"None","discount":"Up to 30%","valid_until":"2026-12-31","affiliate_url":"https://www.amazon.com/?tag=mobfas11-20","button_label":"Shop Amazon","country":"GLOBAL","rank":9},
  {"id":"gl-klook","type":"deal","platform":"Klook","title":"Klook Global Attractions & Passes","description":"Attractions and passes worldwide.","code":None,"min_purchase":"None","discount":"3~6%","valid_until":"2026-12-31","affiliate_url":"https://www.klook.com/?aid=119996","button_label":"Explore","country":"GLOBAL","rank":10},
  {"id":"gl-booking-global","type":"deal","platform":"Booking.com","title":"Booking.com Worldwide Hotels","description":"Hotels worldwide with free cancellation.","code":None,"min_purchase":"None","discount":"3~6%","valid_until":"2026-12-31","affiliate_url":"https://www.booking.com/index.html?aid=7864295","button_label":"Search Hotels","country":"GLOBAL","rank":11},
]

for store_key, new_deals in [("JP",new_jp),("KR",new_kr),("GLOBAL",new_gl)]:
    existing_ids = {d["id"] for d in data["stores"][store_key]["deals"]}
    for d in new_deals:
        if d["id"] not in existing_ids:
            data["stores"][store_key]["deals"].append(d)

with open(path, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("done")
