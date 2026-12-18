// 리포트 선택본에서 내보낸 파일 — 원본·생성 스크립트는 리서치 작업 폴더 reports/build/export_team_at.py (2026-12-18).
// 문구를 고칠 때는 이 파일을 직접 고쳐도 된다. 다시 내보내면 덮어쓴다.

export type RoastSeg = string | { cite: number } | { tag: string };
export type RoastBlock =
  | { type: 'p'; segs: RoastSeg[] }
  | { type: 'h3'; text: string }
  | { type: 'fig'; index: number }
  | { type: 'table'; head: string[]; rows: string[][] };
export type RoastSection = { id: string; title: string; blocks: RoastBlock[] };
export type RoastSource = { url: string; label: string };

// 출처 — 번호는 본문에 처음 나오는 순서(1부터). 본문의 { cite: n } 이 이 배열의 n-1 번째를 가리킨다.
export const ROAST_SOURCES: RoastSource[] = [
  {
    "url": "https://www.scottrao.com/blog/2020/4/8/how-to-choose-a-roasting-machine",
    "label": "Scott Rao 2020"
  },
  {
    "url": "https://www.scottrao.com/blog/imfvsloring",
    "label": "Scott Rao: IMF vs Loring"
  },
  {
    "url": "https://www.fengjen.com.tw/download/0/R103manual/",
    "label": "후지로얄 매뉴얼"
  },
  {
    "url": "https://dailycoffeenews.com/2019/05/24/can-you-taste-the-roasting-system-matching-roasting-profiles-on-different-machines",
    "label": "Cooper & Hoos 2019"
  },
  {
    "url": "https://pubmed.ncbi.nlm.nih.gov/33282263/",
    "label": "Bolka & Emire 2020"
  },
  {
    "url": "https://www.mdpi.com/2306-5710/6/4/70",
    "label": "Alstrup 외 2020"
  },
  {
    "url": "https://www.mdpi.com/2306-5710/6/2/29",
    "label": "Münchow 외 2020"
  },
  {
    "url": "https://escholarship.org/content/qt2pn5r7qx/qt2pn5r7qx.pdf",
    "label": "Anokye-Bempah 외 2024"
  },
  {
    "url": "https://sca.coffee/sca-news/25/issue-22/understanding-coffee-sweetness-324dy",
    "label": "SCA 25 매거진"
  },
  {
    "url": "https://peppino.jp/reading/category2/3044",
    "label": "Peppino"
  },
  {
    "url": "https://a4rt.com/coffee/705/",
    "label": "a4rt"
  },
  {
    "url": "https://browncherry.co.kr/article/%EC%9E%90%EC%9C%A0%EA%B2%8C%EC%8B%9C%ED%8C%90/5/13157/",
    "label": "브라운체리"
  },
  {
    "url": "https://afroaster.com/coffeeroasting-chigai",
    "label": "AFRO BLOG"
  },
  {
    "url": "https://www.fuji-royal.jp/faq/947/",
    "label": "후지로얄 FAQ"
  },
  {
    "url": "https://www.linkedin.com/pulse/single-double-wall-drums-kuban-coffee-processing-master",
    "label": "Kuban"
  },
  {
    "url": "https://www.sanfranroaster.com/blog/the-makeup-of-a-san-fran-roaster-quality-materials-for-the-finest-roast",
    "label": "San Franciscan"
  },
  {
    "url": "https://www.fcmedia.co.kr/news/articleView.html?idxno=13487",
    "label": "창업&프랜차이즈"
  },
  {
    "url": "https://www.coffeeforums.com/threads/double-wall-drum.14232/",
    "label": "Mill City 포럼 글"
  },
  {
    "url": "https://bcroasters.com/questions-%26-answers",
    "label": "BC Roasters"
  },
  {
    "url": "https://coffeetec.com/blogs/guide/probat-vs-diedrich-roaster",
    "label": "CoffeeTec"
  },
  {
    "url": "https://blog.naver.com/economy_kim/222246635256",
    "label": "사용자 후기"
  },
  {
    "url": "https://www.diedrichroasters.com/difference/",
    "label": "Diedrich"
  },
  {
    "url": "https://blog.naver.com/roastworks/220628324088",
    "label": "roastworks"
  },
  {
    "url": "https://blog.naver.com/unseokcoffee/224046902817",
    "label": "운석커피"
  },
  {
    "url": "https://www.gcrmag.com/diedrichs-purposeful-focus-on-green-roasting",
    "label": "Global Coffee Report 2013"
  },
  {
    "url": "https://dailycoffeenews.com/2025/12/03/diedrich-unveils-dr-280-its-upgraded-four-bag-roaster/",
    "label": "Daily Coffee News 2025"
  },
  {
    "url": "https://www.probat.com/products/machines/roasting/p60/",
    "label": "Probat P60"
  },
  {
    "url": "https://perfectdailygrind.com/2024/02/drum-fluid-bed-how-roasters-affect-coffee-flavour/",
    "label": "Perfect Daily Grind 2024"
  },
  {
    "url": "https://loring.com/wp-content/uploads/2020/11/Loring-Tech-Paper-Avoiding-Roasting-Defects-1010764-RevA.pdf",
    "label": "Loring 기술 문서"
  },
  {
    "url": "https://www.gcrmag.com/loring-smart-roasters-incidental-success",
    "label": "Global Coffee Report 2013"
  },
  {
    "url": "https://www.unionroasted.com/blog/08/24/an-introduction-to-the-newest-member-of-our-little-family-the-loring-smart-roaster/",
    "label": "Union"
  },
  {
    "url": "https://blog.naver.com/kamakkk/223339285154",
    "label": "소비자 후기"
  },
  {
    "url": "https://typhoonroasters.blogspot.com/2025/07/what-is-air-roasted-coffee-and-why-its.html",
    "label": "Typhoon"
  },
  {
    "url": "https://kaladicoffee.com/?p=39659",
    "label": "Kaladi Coffee"
  },
  {
    "url": "https://www.coffeeforums.com/threads/fluid-bed-vs-drum-roaster-exact-same-results.13230/page-2",
    "label": "coffeeforums"
  },
  {
    "url": "https://cdn.shopify.com/s/files/1/0268/6504/1608/files/STRONGHOLD_BROCHURE_EN.pdf",
    "label": "Stronghold 브로슈어"
  },
  {
    "url": "https://blog.naver.com/rhyme_coffee/223199153445",
    "label": "rhyme_coffee"
  }
];

export const ROAST_SECTIONS: RoastSection[] = [
  {
    "title": "열원과 드럼의 구분",
    "blocks": [
      {
        "type": "p",
        "segs": [
          "직화·반열풍·열풍이라는 국내 구분은 한국·일본 시장의 관행어다. 유럽·미국 제조사는 공식 사양에 이런 분류를 쓰지 않는다. 그래서 이 문서는 스콧 라오의 네 갈래 분류(클래식 드럼, 간접 가열 드럼, 재순환, 유동층)를 한국식 용어에 대응시켜 쓴다",
          {
            "cite": 1
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "관건은 원두가 뜨거운 금속에서 받는 전도 열의 비중이다. 라오의 설명으로는 전도가 지나치면 커피가 거칠어지고 섬세함이 줄어든다. 얇은 단일벽 드럼이 그 원인이 되기 쉽다는 말도 했다. 이중 드럼은 안쪽 벽 온도를 더 낮게 유지해 티핑·스코칭 위험을 낮춘다는 것이 같은 글의 설명이다",
          {
            "cite": 1
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "숙련된 로스터가 볶는다는 전제에서, 드럼 로스트는 열풍 로스트보다 바디가 조금 더 있고 향미 선명도는 조금 떨어진다고 라오는 본다",
          {
            "cite": 2
          },
          ". 여기까지는 모두 실무자 의견이다. 브랜드끼리 블라인드 테이스팅을 했거나 계측으로 비교한 자료는 찾지 못했다."
        ]
      },
      {
        "type": "fig",
        "index": 0
      },
      {
        "type": "fig",
        "index": 1
      },
      {
        "type": "fig",
        "index": 2
      },
      {
        "type": "p",
        "segs": [
          "직화와 반열풍의 차이를 가장 명확하게 보여 주는 자료는 후지로얄 매뉴얼이다. 반열풍 실린더는 철판 한 장으로 돼 있다. 직화 실린더는 같은 철판에 구멍을 뚫었다. 직화에서는 불꽃 끝이 이 구멍을 지나 원두에 닿는다는 얘기다",
          {
            "cite": 3
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "로링과 IMF는 같은 재순환 원리를 쓰지만 드럼은 서로 다르다. 로링은 막힌 강철 원통 안에서 패들을 돌리며, 풍량은 가스 세팅에 연동된다. IMF는 타공 드럼을 쓰고 풍량은 배기팬으로 따로 제어한다",
          {
            "cite": 2
          },
          ". 다만 이 글을 쓴 사람이 자기 로스터리에 IMF를 들인 구매자라는 점을 짚어 둔다."
        ]
      }
    ],
    "id": "roast-structure"
  },
  {
    "title": "구조별 향미 경향",
    "blocks": [
      {
        "type": "p",
        "segs": [
          "로스터 구조마다 \"산미에 좋다\", \"단맛에 좋다\"는 말이 따라붙는다. 그 말이 어디서 나왔는지 찾아보니 거의 전부 실무자 경험담이거나 판매사 설명이었다. 같은 생두를 같은 프로파일로 볶아 구조끼리 비교한 측정 자료는 찾지 못했다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "비교 자료로 확인된 두 건은 오히려 차이가 없다는 쪽이다. 로스트 매거진 2019년 5/6월호의 삼점 검사는 프로밧·로링·디드릭 등에서 프로파일을 맞춰 볶은 커피를 썼는데, 1,737번 가운데 515번만 맞혀 정답률이 29.65%였다. 찍었을 때 기대값인 33.33%보다 낮다",
          {
            "cite": 4
          },
          ". 직화 드럼은 이 검사에 없었다. 드럼·유동층·팬 로스터를 비교한 논문도 컵 품질에 유의한 차이가 없다고 보고했다. 다만 커퍼가 세 명뿐이고 프로파일이 공개되지 않은 작은 연구다",
          {
            "cite": 5
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "측정 연구가 가리키는 변수는 기계가 아니라 시간과 색이다. 같은 색으로 볶았을 때 1차 크랙 이후 시간(디벨롭)을 90초에서 390초로 늘리자 구연산은 4.33mM에서 3.73mM로, 사과산은 1.22mM에서 0.95mM로 줄었고, 시음한 산미도 함께 낮아졌다. 단맛 점수 역시 디벨롭이 가장 짧을 때 가장 높았다. 바디는 변하지 않았다",
          {
            "cite": 6
          },
          {
            "cite": 7
          },
          ". 곡선 모양보다 어디서 멈추느냐가 더 크다는 연구도 있다. 5kg 드럼에서 곡선 일곱 가지를 비교했더니 적정 산도는 어느 곡선에서나 1차 크랙 무렵에 정점을 찍었다",
          {
            "cite": 8
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "단맛은 남은 당에서 오지 않는다. 생두의 설탕은 로스팅 중 97~100% 분해되고, 추출한 커피의 당은 사람이 느낄 수 있는 농도에 한참 못 미친다",
          {
            "cite": 9
          },
          ". 커피의 단맛은 달콤한 향과 쓴맛·탄 맛이 적을 때 생기는 인상에 가깝다. \"마이야르 구간을 길게 끌면 달아진다\"는 통설을 뒷받침하는 측정 자료는 찾지 못했다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "그래서 아래 설명은 이렇게 읽어야 한다. 구조가 맛을 정하는 것이 아니다. 구조는 어떤 프로파일을 하기 쉽고 어떤 프로파일을 하기 어려운지를 정한다. 산미를 살리려면 밝은 색에서 짧게 끝내는 로스팅이 필요하고, 그런 로스팅을 무리 없이 해내는 구조가 \"산미에 좋은 기계\"로 불리게 된다."
        ]
      },
      {
        "type": "table",
        "head": [
          "구조",
          "흔히 붙는 말",
          "프로파일에 주는 영향",
          "근거 수준"
        ],
        "rows": [
          [
            "가스 직화",
            "구수한 향, 진한 바디와 쓴맛, 강한 개성. 산미는 약함",
            "열이 빨리 들어가고 화력 변화가 바로 반영됨. 화력 실수에 대해 취약함",
            "실무자 의견. 서로 엇갈림"
          ],
          [
            "가스 반열풍 · 단일벽",
            "균형 잡히고 깔끔함",
            "반응이 빨라 짧고 강한 프로파일이 가능함. 벽이 얇으면 전도가 과해지기 쉬움",
            "제조사·실무자 의견"
          ],
          [
            "가스 반열풍 · 이중벽·주철",
            "단맛·바디라는 말과 산미라는 말이 함께 있음",
            "티핑·스코칭이 적고 안정적임. 반응이 느리고 예열이 김",
            "제조사·실무자 의견. 향미 주장은 서로 모순"
          ],
          [
            "적외선 간접 가열",
            "부드럽고 단맛·바디 중심",
            "열 변화가 느려 완만한 프로파일이 기본이 됨. 짧고 강한 프로파일은 어려움",
            "판매사·사용자 의견. 제조사는 주장하지 않음"
          ],
          [
            "열풍형 드럼",
            "깨끗함. 바디가 부족하다는 평도 있음",
            "대형 설비에서 배치가 고름",
            "제조사 설명, 실무자 의견 한 건"
          ],
          [
            "재순환 열풍",
            "깨끗하고 선명함. 바디는 가벼움",
            "달궈진 드럼에서 생기는 결점이 적음",
            "제조사·실무자 의견. 서로 엇갈림"
          ],
          [
            "유동층",
            "밝고 깨끗함",
            "원두를 띄워 교반하므로 고르게 익음. 짧은 로스팅이 쉬움",
            "제조사 주장. 서로 엇갈림"
          ],
          [
            "전기 + 할로겐",
            "클린컵. 특정 향미 쪽으로 기울지 않음",
            "세 가지 열을 따로 조절해 성격을 옮길 수 있음",
            "제조사 설명, 사용자 실험 한 건"
          ]
        ]
      },
      {
        "type": "h3",
        "text": "가스 직화"
      },
      {
        "type": "p",
        "segs": [
          "일본과 국내 자료의 다수는 직화를 구수하고 그을린 향, 진한 바디와 쓴맛, 강한 개성 쪽으로 설명한다. 산미는 뒤로 물러난다고 본다",
          {
            "cite": 10
          },
          ". 이유로는 두 가지를 든다. 불꽃과 복사열이 원두 표면을 먼저 익힌다는 것, 그리고 채프가 타공으로 떨어져 불에 타면서 그 연기가 원두에 밴다는 것이다. 뒤쪽 설명은 드럼을 직화에서 반열풍으로 바꿔 본 로스터의 관찰이다",
          {
            "cite": 11
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "반대 의견도 있다. 직화 원두를 파는 국내 업체는 직화가 산미와 과일 향을 더 또렷하게 만든다고 말한다",
          {
            "cite": 12
          },
          ". 프로파일이 같으면 반열풍과 뚜렷한 차이가 없다는 로스터도 있다",
          {
            "cite": 13
          },
          ". 제조사인 후지로얄은 구조만 설명할 뿐 맛에 대해서는 아무 주장도 하지 않는다",
          {
            "cite": 14
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "직화는 같은 화력에서 열이 더 빨리 들어간다는 관찰이 여럿이다. 빠른 로스팅은 측정 연구에서 산이 더 남는 쪽이다. 그렇다면 \"직화는 산미가 약하다\"는 인상은 구조보다 직화를 쓰는 매장이 강배전을 택해 온 관행에서 왔을 수 있다 ",
          {
            "tag": "[추정]"
          },
          "."
        ]
      },
      {
        "type": "h3",
        "text": "가스 반열풍"
      },
      {
        "type": "p",
        "segs": [
          "반열풍은 드럼 벽에 따라 말이 갈린다. 강철 단일벽은 화력 변화에 빨리 반응해서 짧고 강한 프로파일을 하기 쉽다. 단일벽과 이중벽을 모두 만드는 제조사도 단일벽이 빠르고 공격적인 로스팅에 맞는다고 설명한다",
          {
            "cite": 15
          },
          ". 단일벽 제조사인 샌프란시스칸은 이중벽이 과일·꽃 향을 죽인다고까지 말하지만, 자기 제품을 파는 쪽의 주장이다",
          {
            "cite": 16
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "이중벽과 주철 드럼의 향미 설명은 출처끼리 맞지 않는다. 국내 업계 매체의 같은 기사 안에서 기센은 복사열과 전도열로 볶아 단맛과 바디에 강하다고 하고, 이지스터는 두꺼운 드럼과 높은 대류열로 산미가 높다고 한다",
          {
            "cite": 17
          },
          ". 설계 쪽 설명은 또 다르다. 이중벽은 안쪽 벽 온도를 낮춰 전도를 줄이고 공기를 주된 열 경로로 만든다는 것이다",
          {
            "cite": 18
          },
          ". 기센 본사의 제품 페이지에는 단맛·바디 주장이 없다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "출처들이 한목소리로 말하는 것은 향미가 아니라 조작 특성이다. 이중벽과 주철은 티핑·스코칭이 줄고 연속 배치가 안정적이다. 대신 반응이 느리고 예열이 두세 배 걸린다",
          {
            "cite": 19
          },
          ". 산미를 남기는 짧은 프로파일은 반응이 빠른 단일벽에서 하기 쉽고, 같은 맛을 배치마다 되풀이하기는 이중벽·주철이 쉽다고 정리할 수 있다 ",
          {
            "tag": "[추정]"
          },
          "."
        ]
      },
      {
        "type": "h3",
        "text": "적외선 간접 가열"
      },
      {
        "type": "p",
        "segs": [
          "\"디드릭은 단맛에 좋다\"는 말은 판매사와 사용자에게서 나온다. 미국 판매사는 디드릭이 더 둥글고 단 커피를 낸다고 소개하고",
          {
            "cite": 20
          },
          ", 국내 사용자들도 부드럽고 단맛 좋은 커피를 만들기 좋다고 적는다",
          {
            "cite": 21
          },
          ". 정작 디드릭 본사는 자사 기술이 향미에 영향을 주지 않는다고 적는다",
          {
            "cite": 22
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "사용자들이 드는 이유는 적외선 그 자체가 아니다. 화력을 급하게 바꾸기 어렵고 드럼 회전이 느려서 로스팅이 완만하게 흘러간다는 것이다",
          {
            "cite": 23
          },
          {
            "cite": 24
          },
          ". 적외선 버너는 드럼과 공기를 데우는 수단이고, 원두는 막힌 드럼 안에 있어 적외선을 직접 받지 않는다. 창업자 스테판 디드릭도 로스팅 에너지의 70~80%는 공기가, 나머지 20~30%는 전도열이 맡는다고 말했다",
          {
            "cite": 25
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "그러니 디드릭의 단맛 평판은 \"느리고 완만한 프로파일이 기본값이 되는 기계\"라는 뜻으로 읽는 편이 안전하다. 짧고 강한 프로파일은 하기 어렵다. 디드릭도 신형 DR-280에서 적외선 버너를 빼면서 드럼의 열 관성과 버너 반응성을 이유로 들었다",
          {
            "cite": 26
          },
          ". 다만 앞의 측정 연구에서는 단맛이 짧은 디벨롭에서 가장 높았다. 완만한 로스팅이 단맛을 만든다는 설명은 측정으로 확인된 것이 아니다."
        ]
      },
      {
        "type": "h3",
        "text": "열풍형 드럼"
      },
      {
        "type": "p",
        "segs": [
          "버너를 드럼 밖 연소실에 두는 대형 기종이다. 프로밧은 P60의 열 전달을 \"주로 대류\"라고 적고, 10~18분의 긴 로스팅이 향 발달을 돕는다고만 말한다",
          {
            "cite": 27
          },
          ". 산미나 단맛에 관한 주장은 없다. 세계 로스팅 대회 준우승자 시모 크리스티디는 간접 가열 기계의 커피가 아주 깨끗하지만 바디가 부족했고, 드럼을 직접 데우는 기계에서 단맛과 바디가 더 두드러졌다고 말한다",
          {
            "cite": 28
          },
          ". 한 사람의 의견이다."
        ]
      },
      {
        "type": "h3",
        "text": "재순환 열풍"
      },
      {
        "type": "p",
        "segs": [
          "로링은 대류가 주된 열이라 달궈진 금속에서 생기는 결점이 없다고 설명한다",
          {
            "cite": 29
          },
          ". 저산소 환경이 향미를 지킨다는 말은 2013년 업계지 기사에 나오는데, 설계자 스스로 부수적인 효과라고 했고 지금의 로링 자료에는 없다",
          {
            "cite": 30
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "써 본 사람들의 말은 엇갈린다. 깨끗하고 산미가 선명해지는 대신 바디가 가벼워진다는 평이 많다. 한편 로링을 쓰는 한 로스터리는 에스프레소와 브라질 같은 무른 생두에 가장 잘 맞는다고 하고",
          {
            "cite": 28
          },
          ", 다른 로스터리는 기계를 바꿔도 맛은 그대로라고 고객에게 안내한다",
          {
            "cite": 31
          },
          ". 국내 한 소비자는 같은 로스터리의 게이샤를 프로밧 로스팅분과 로링 로스팅분으로 마셔 보고, 로링 쪽이 단맛은 절제되고 향이 다양했다고 적었다",
          {
            "cite": 32
          },
          ". 같은 로트도, 블라인드도 아니다."
        ]
      },
      {
        "type": "h3",
        "text": "유동층"
      },
      {
        "type": "p",
        "segs": [
          "유동층은 드럼 없이 열풍으로 원두를 띄워 교반한다. 원두가 닿아서 탈 뜨거운 금속이 없고, 채프가 바로 날아가 연기가 배지 않는다는 것이 제조사들의 설명이다",
          {
            "cite": 33
          },
          ". 발명자 마이클 시베츠는 유동층 커피가 더 밝다고 썼다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "그런데 시베츠의 글을 실은 판매사는 같은 페이지에서 유동층 커피가 산이 적다고 적는다",
          {
            "cite": 34
          },
          ". \"밝다\"와 \"산이 적다\"가 한 페이지에 함께 있는 셈이다. 포럼에는 유동층 커피가 바디와 산미, 여운에서 감점되고 밋밋하다는 비판과, 그 채점 기준이 드럼 커피에 맞춰져 있다는 반론이 함께 올라와 있다",
          {
            "cite": 35
          },
          ". 확실히 말할 수 있는 것은 열 전달이 빨라 짧은 로스팅이 쉽다는 점까지다."
        ]
      },
      {
        "type": "h3",
        "text": "전기 + 할로겐"
      },
      {
        "type": "p",
        "segs": [
          "스트롱홀드는 열풍, 할로겐 램프, 드럼 히터를 따로 조절한다. 제조사는 이 기계를 산미나 단맛 어느 한쪽이 아니라 여러 성격을 오갈 수 있는 기계로 내세운다",
          {
            "cite": 36
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "국내 사용자 한 명이 다른 조건을 고정하고 할로겐 세기만 바꿔 워시드 에티오피아를 볶아 본 기록이 있다. 할로겐을 세게 하자 산미의 강도와 폭이 줄고 흑설탕 같은 단맛과 묵직함이 두드러졌다. 약하게 하자 시트러스 산미가 살았지만 단맛이 받쳐 주지 못했다",
          {
            "cite": 37
          },
          ". 복사열이 늘면 산미가 줄고 단맛과 무게가 는다는 방향이다. 다만 한 번의 시행이고, 할로겐을 올리면 전체 열량도 함께 늘어서 복사열만의 효과인지는 가려지지 않았다. 글쓴이는 제조사 서포터즈 활동 중이었다."
        ]
      },
      {
        "type": "h3",
        "text": "교육에서 기억할 것"
      },
      {
        "type": "p",
        "segs": [
          "첫째, 구조를 보고 맛을 단정하지 않는다. 프로파일을 맞추면 사람은 기계를 구별하지 못했다. 둘째, 산미와 단맛은 색과 시간에서 갈린다. 밝은 색에서 짧게 끝낸 로스팅이 산미와 단맛을 둘 다 높게 받았다. 셋째, 구조가 실제로 바꾸는 것은 조작의 폭이다. 반응이 빠른 기계는 짧고 강한 로스팅을, 열을 오래 품는 기계는 완만하고 안정적인 로스팅을 하기 쉽다. 납품처가 \"우리 기계는 단맛에 좋다\"고 말할 때는 그 기계로 어떤 프로파일을 쓰는지를 함께 물어야 한다."
        ]
      }
    ],
    "id": "roast-flavor"
  }
];
