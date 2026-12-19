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
    "url": "https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf",
    "label": "Schenker 2000"
  },
  {
    "url": "https://www.frontiersin.org/articles/10.3389/frfst.2025.1603783/full",
    "label": "Bustos-Vanegas 외 2025"
  },
  {
    "url": "https://loring.com/wp-content/uploads/2020/11/Loring-Tech-Paper-Avoiding-Roasting-Defects-1010764-RevA.pdf",
    "label": "로링 기술 문서"
  },
  {
    "url": "https://perfectdailygrind.com/2020/04/roast-defects-in-coffee-how-to-identify-them-in-the-cup/",
    "label": "Perfect Daily Grind 2020"
  },
  {
    "url": "https://cdn.shopify.com/s/files/1/0958/8450/files/CRC_Sample_Pages.pdf",
    "label": "Rao, The Coffee Roaster's Companion"
  },
  {
    "url": "https://www.roastmagazine.com/s/Roast_SeptOct23_Feature1_BalancingEfficiencyAndQuality.pdf",
    "label": "Roast Magazine 2023"
  },
  {
    "url": "https://alphavisa.com/asic/2023/documents/book-of-abstracts/ASIC16-1995_Kyoto-Japan-Vol1.pdf",
    "label": "Kino & Takagi 1995"
  },
  {
    "url": "https://royalcoffee.com/blogs/blog/go-with-the-airflow-contextualizing-fan-speed-and-convection-in-roasting-equipment",
    "label": "Royal Coffee"
  },
  {
    "url": "https://perfectdailygrind.com/2019/10/a-guide-to-different-heat-types-in-roasting-equipment/",
    "label": "Perfect Daily Grind 2019"
  },
  {
    "url": "https://www.jstage.jst.go.jp/article/jhej1987/53/4/53_4_323/_article/-char/en",
    "label": "Sugiyama & Shibukawa 2002"
  },
  {
    "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6891297",
    "label": "Aboud 외 2019"
  },
  {
    "url": "https://www.mdpi.com/2306-5710/9/4/87",
    "label": "Gottstein 외 2023"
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
    "title": "열이 원두에 닿는 세 가지 방식",
    "blocks": [
      {
        "type": "p",
        "segs": [
          "로스터 안에서 원두는 세 가지 길로 열을 받는다. 달궈진 드럼에 닿아서 받는 열(전도), 뜨거운 공기에 감싸여 받는 열(대류), 불꽃과 달궈진 벽과 히터가 내쏘는 열(복사)이다. 어느 로스터나 셋을 모두 쓰고 비중만 다르다",
          {
            "cite": 4
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "세 방식이 다른 것은 원두 겉에 열이 닿는 모양이다. 원두 속으로는 어느 방식이든 원두 자체를 타고 열이 들어간다. 원두는 속까지 한 번에 데워지는 크기가 아니어서",
          {
            "cite": 5
          },
          ", 열을 세게 몰아붙이면 방식과 상관없이 겉이 속보다 앞서 간다 ",
          {
            "tag": "[추정]"
          },
          "."
        ]
      },
      {
        "type": "table",
        "head": [
          "방식",
          "원두에 하는 일",
          "로스터가 보는 것",
          "근거 수준"
        ],
        "rows": [
          [
            "달궈진 드럼(전도)",
            "닿는 자리 한 점에 열이 몰림",
            "초반의 검은 점(스코칭), 후반의 평평한 면 그을림(페이싱)",
            "교과서·실무자 일치. 맛에 대한 말은 실무자 의견"
          ],
          [
            "열풍(대류)",
            "원두 둘레 전체를 데움. 수증기·연기·채프를 실어 나름",
            "원두끼리 색이 고름. 금속에서 생기는 결점이 적음",
            "박사논문 실측, 실무자 의견"
          ],
          [
            "복사",
            "겉이나 겉 바로 아래 얕은 층에 흡수됨",
            "따로 재거나 조절하기 어려움",
            "식품 실측(원두 아님). 커피는 학회 발표 1건"
          ]
        ]
      },
      {
        "type": "h3",
        "text": "달궈진 드럼(전도)"
      },
      {
        "type": "p",
        "segs": [
          "달궈진 드럼은 원두가 닿는 자리 한 점에 열을 몰아준다. 드럼이 원두가 받아낼 수 있는 것보다 뜨거우면 그 자리만 탄다. 원두가 갈색으로 변하기 전에 겉에 검은 점이 생기는 스코칭이 그것이다",
          {
            "cite": 6
          },
          ". 스코칭이 난 커피는 스모키하고 쓰며 재 같은 맛이 난다고들 한다. 측정이 아니라 실무자 의견이다",
          {
            "cite": 7
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "위험한 구간은 두 번이다. 드럼은 열을 모아 두었다가 투입 직후 몇 분 동안 가장 많이 내놓는다",
          {
            "cite": 8
          },
          ". 스코칭이 초반에 생기는 이유다. 후반에는 부푼 원두가 드럼 벽에 눌리면서 평평한 면이 그을리는 페이싱이 생긴다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "전도를 키우는 조건은 출처들이 거의 같게 꼽는다. 투입 온도가 높을 때, 드럼이 너무 느려 원두가 금속에 오래 닿을 때, 너무 빨라 원심력으로 벽에 붙을 때, 얇은 단일벽 드럼에 원두를 많이 넣었을 때다. 내추럴과 허니 가공 원두가 더 잘 탄다는 말도 있다",
          {
            "cite": 9
          },
          ". 이중벽 드럼은 안쪽 벽이 덜 뜨거워 이 위험을 줄인다. 다만 조건별로 결점 수를 센 연구는 찾지 못했다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "원두 끝이 검게 타는 티핑은 전도 탓으로만 볼 수 없다. 전도라는 설명, 너무 빠른 가열이라는 설명, 초반의 과한 열풍이라는 설명이 함께 있고 합의가 없다. 대류 위주 기계를 파는 로링도 티핑은 자사 기계에서 생긴다고 적었다."
        ]
      },
      {
        "type": "h3",
        "text": "열풍(대류)"
      },
      {
        "type": "p",
        "segs": [
          "열풍은 원두 둘레 전체를 감싸 데우고, 공기량이 많을수록 열이 빨리 들어간다. 생두 1kg에 쓰는 공기는 전통적인 드럼의 약 1kg에서 완전 유동층의 약 150kg까지 벌어진다(Schenker 2000). 열풍은 열만 주지 않는다. 원두에서 나온 수증기와 연기, 채프를 실어 내보낸다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "열풍이 고르다는 말은 원두끼리의 색과 원두 한 알의 둘레를 두고 하는 말이다. 원두 속까지 고르다는 뜻이 아니다. 고속 열풍으로 볶은 원두는 겉의 갈색 물질이 속보다 많았다는 측정이 있다. 원적외선 로스터를 만든 회사의 학회 발표라 감안해서 읽어야 한다",
          {
            "cite": 10
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "풍량과 맛의 관계는 단정하기 어렵다. 풍량을 높이면 바디와 로스티함이 줄어든다는 것이 통념이고 로열 커피의 자체 시험도 대체로 그랬다. 그런데 같은 시험의 디드릭에서는 공기를 닫은 쪽이 더 밝고 달았다. 닫은 쪽이 3분 빨리 끝나 풍량과 시간이 섞인 결과다",
          {
            "cite": 11
          },
          ". 공기를 극단적으로 많이 쓴 실험실 유동층의 커피는 산업용 로스터의 커피보다 밋밋하고 둔했다는 보고가 있으나, 저자 스스로 예비 결과라고 했다(Schenker 2000)."
        ]
      },
      {
        "type": "p",
        "segs": [
          "같은 배전도라도 빨리 볶으면 원두가 더 부푼다. 열풍 260°C로 짧게 볶은 원두의 부피는 1g당 1,609mm³, 220°C로 길게 볶은 원두는 1,350mm³였다(1,609 ÷ 1,350 = 1.19, 약 19% 큼). 빨리 볶은 쪽은 겉으로 올라오는 기름도 훨씬 많았다(Schenker 2000). 두 조건 모두 열풍이었으므로 이것은 열풍의 효과가 아니라 가열 속도의 효과다."
        ]
      },
      {
        "type": "h3",
        "text": "복사"
      },
      {
        "type": "p",
        "segs": [
          "복사는 달궈진 드럼 벽, 타공 드럼 아래의 불꽃, 적외선·할로겐 히터에서 온다. 원두가 벽에 닿지 않고 공기가 멈춰 있어도 받는 열이다. 실무에서는 따로 재기 어렵고 조절하기는 더 어렵다",
          {
            "cite": 12
          },
          ". 디드릭 같은 적외선 버너는 드럼을 데우는 데 쓰이므로, 원두가 받는 열은 대부분 전도와 대류다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "\"적외선은 원두 속부터 볶는다\"는 말은 측정 근거를 찾지 못했다. 젖은 모형 식품으로 잰 실험에서 원적외선은 겉에서 1mm보다 깊은 곳에 영향을 주지 못했고, 할로겐(근적외선)은 1~3mm까지 영향을 줬다",
          {
            "cite": 13
          },
          ". 식품공학 리뷰도 적외선 가열은 얕은 층에서 흡수되는 겉 가열이라고 정리한다",
          {
            "cite": 14
          },
          ". 원두로 침투 깊이를 잰 자료는 없다. 할로겐은 겉만 쬐는 것은 아닐 수 있다는 정도까지 말할 수 있고, 어느 경우든 속에서 밖으로 데우는 것은 아니다 ",
          {
            "tag": "[추정]"
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "적외선으로 볶은 커피를 잰 연구는 두 건을 확인했다. 원적외선으로 볶은 원두는 겉과 속의 갈색 물질 양이 거의 같았다는 1995년 발표가 있는데, 앞서 말한 제조사 관계 연구다(Kino & Takagi 1995). 2023년 논문은 드럼·적외선·열풍 로스터에 같은 온도 곡선을 줬을 때 적외선 쪽의 성분 변화가 조금 늦었다고 보고했다. 색과 맛은 재지 않았다",
          {
            "cite": 15
          },
          ". 속부터 빨리 익는다는 말과는 반대 방향의 결과다."
        ]
      },
      {
        "type": "h3",
        "text": "세 방식에서 기억할 것"
      },
      {
        "type": "p",
        "segs": [
          "드럼에 닿는 열은 한 점에 몰리므로 투입 온도와 드럼 속도, 투입량으로 다스린다. 열풍은 둘레를 고르게 데우지만 속까지 고르게 하지는 않는다. 복사는 있다는 것만 알고, 속부터 볶는다는 설명은 믿지 않는다. 세 방식 가운데 어느 하나가 맛을 정한다는 측정은 없고, 빨리 볶느냐 천천히 볶느냐가 원두의 부피와 기름을 바꾼다는 측정은 있다."
        ]
      }
    ],
    "id": "roast-heat"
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
            "cite": 16
          },
          ". 직화 드럼은 이 검사에 없었다. 드럼·유동층·팬 로스터를 비교한 논문도 컵 품질에 유의한 차이가 없다고 보고했다. 다만 커퍼가 세 명뿐이고 프로파일이 공개되지 않은 작은 연구다",
          {
            "cite": 17
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "측정 연구가 가리키는 변수는 기계가 아니라 시간과 색이다. 같은 색으로 볶았을 때 1차 크랙 이후 시간(디벨롭)을 90초에서 390초로 늘리자 구연산은 4.33mM에서 3.73mM로, 사과산은 1.22mM에서 0.95mM로 줄었고, 시음한 산미도 함께 낮아졌다. 단맛 점수 역시 디벨롭이 가장 짧을 때 가장 높았다. 바디는 변하지 않았다",
          {
            "cite": 18
          },
          {
            "cite": 19
          },
          ". 곡선 모양보다 어디서 멈추느냐가 더 크다는 연구도 있다. 5kg 드럼에서 곡선 일곱 가지를 비교했더니 적정 산도는 어느 곡선에서나 1차 크랙 무렵에 정점을 찍었다",
          {
            "cite": 20
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "단맛은 남은 당에서 오지 않는다. 생두의 설탕은 로스팅 중 97~100% 분해되고, 추출한 커피의 당은 사람이 느낄 수 있는 농도에 한참 못 미친다",
          {
            "cite": 21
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
            "cite": 22
          },
          ". 이유로는 두 가지를 든다. 불꽃과 복사열이 원두 표면을 먼저 익힌다는 것, 그리고 채프가 타공으로 떨어져 불에 타면서 그 연기가 원두에 밴다는 것이다. 뒤쪽 설명은 드럼을 직화에서 반열풍으로 바꿔 본 로스터의 관찰이다",
          {
            "cite": 23
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "반대 의견도 있다. 직화 원두를 파는 국내 업체는 직화가 산미와 과일 향을 더 또렷하게 만든다고 말한다",
          {
            "cite": 24
          },
          ". 프로파일이 같으면 반열풍과 뚜렷한 차이가 없다는 로스터도 있다",
          {
            "cite": 25
          },
          ". 제조사인 후지로얄은 구조만 설명할 뿐 맛에 대해서는 아무 주장도 하지 않는다",
          {
            "cite": 26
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
            "cite": 27
          },
          ". 단일벽 제조사인 샌프란시스칸은 이중벽이 과일·꽃 향을 죽인다고까지 말하지만, 자기 제품을 파는 쪽의 주장이다",
          {
            "cite": 28
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "이중벽과 주철 드럼의 향미 설명은 출처끼리 맞지 않는다. 국내 업계 매체의 같은 기사 안에서 기센은 복사열과 전도열로 볶아 단맛과 바디에 강하다고 하고, 이지스터는 두꺼운 드럼과 높은 대류열로 산미가 높다고 한다",
          {
            "cite": 29
          },
          ". 설계 쪽 설명은 또 다르다. 이중벽은 안쪽 벽 온도를 낮춰 전도를 줄이고 공기를 주된 열 경로로 만든다는 것이다",
          {
            "cite": 30
          },
          ". 기센 본사의 제품 페이지에는 단맛·바디 주장이 없다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "출처들이 한목소리로 말하는 것은 향미가 아니라 조작 특성이다. 이중벽과 주철은 티핑·스코칭이 줄고 연속 배치가 안정적이다. 대신 반응이 느리고 예열이 두세 배 걸린다",
          {
            "cite": 31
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
            "cite": 32
          },
          ", 국내 사용자들도 부드럽고 단맛 좋은 커피를 만들기 좋다고 적는다",
          {
            "cite": 33
          },
          ". 정작 디드릭 본사는 자사 기술이 향미에 영향을 주지 않는다고 적는다",
          {
            "cite": 34
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "사용자들이 드는 이유는 적외선 그 자체가 아니다. 화력을 급하게 바꾸기 어렵고 드럼 회전이 느려서 로스팅이 완만하게 흘러간다는 것이다",
          {
            "cite": 35
          },
          {
            "cite": 36
          },
          ". 적외선 버너는 드럼과 공기를 데우는 수단이고, 원두는 막힌 드럼 안에 있어 적외선을 직접 받지 않는다. 창업자 스테판 디드릭도 로스팅 에너지의 70~80%는 공기가, 나머지 20~30%는 전도열이 맡는다고 말했다",
          {
            "cite": 37
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "그러니 디드릭의 단맛 평판은 \"느리고 완만한 프로파일이 기본값이 되는 기계\"라는 뜻으로 읽는 편이 안전하다. 짧고 강한 프로파일은 하기 어렵다. 디드릭도 신형 DR-280에서 적외선 버너를 빼면서 드럼의 열 관성과 버너 반응성을 이유로 들었다",
          {
            "cite": 38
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
            "cite": 39
          },
          ". 산미나 단맛에 관한 주장은 없다. 세계 로스팅 대회 준우승자 시모 크리스티디는 간접 가열 기계의 커피가 아주 깨끗하지만 바디가 부족했고, 드럼을 직접 데우는 기계에서 단맛과 바디가 더 두드러졌다고 말한다",
          {
            "cite": 40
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
            "cite": 6
          },
          ". 저산소 환경이 향미를 지킨다는 말은 2013년 업계지 기사에 나오는데, 설계자 스스로 부수적인 효과라고 했고 지금의 로링 자료에는 없다",
          {
            "cite": 41
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "써 본 사람들의 말은 엇갈린다. 깨끗하고 산미가 선명해지는 대신 바디가 가벼워진다는 평이 많다. 한편 로링을 쓰는 한 로스터리는 에스프레소와 브라질 같은 무른 생두에 가장 잘 맞는다고 하고",
          {
            "cite": 40
          },
          ", 다른 로스터리는 기계를 바꿔도 맛은 그대로라고 고객에게 안내한다",
          {
            "cite": 42
          },
          ". 국내 한 소비자는 같은 로스터리의 게이샤를 프로밧 로스팅분과 로링 로스팅분으로 마셔 보고, 로링 쪽이 단맛은 절제되고 향이 다양했다고 적었다",
          {
            "cite": 43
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
            "cite": 44
          },
          ". 발명자 마이클 시베츠는 유동층 커피가 더 밝다고 썼다."
        ]
      },
      {
        "type": "p",
        "segs": [
          "그런데 시베츠의 글을 실은 판매사는 같은 페이지에서 유동층 커피가 산이 적다고 적는다",
          {
            "cite": 45
          },
          ". \"밝다\"와 \"산이 적다\"가 한 페이지에 함께 있는 셈이다. 포럼에는 유동층 커피가 바디와 산미, 여운에서 감점되고 밋밋하다는 비판과, 그 채점 기준이 드럼 커피에 맞춰져 있다는 반론이 함께 올라와 있다",
          {
            "cite": 46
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
            "cite": 47
          },
          "."
        ]
      },
      {
        "type": "p",
        "segs": [
          "국내 사용자 한 명이 다른 조건을 고정하고 할로겐 세기만 바꿔 워시드 에티오피아를 볶아 본 기록이 있다. 할로겐을 세게 하자 산미의 강도와 폭이 줄고 흑설탕 같은 단맛과 묵직함이 두드러졌다. 약하게 하자 시트러스 산미가 살았지만 단맛이 받쳐 주지 못했다",
          {
            "cite": 48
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
