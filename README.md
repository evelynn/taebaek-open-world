# 태백 오픈월드

[웹에서 플레이](https://evelynn.github.io/taebaek-open-world/) · [시작 화면](previews/highland/title1.jpg) · [태백역](previews/highland/walk.jpg) · [야경](previews/highland/night.jpg)

실제 지도 위에 만든 강원도 태백시 황지동을 걷고, 운전하고, 버스와 기차로 여행하는 3D 게임입니다. WebGL2를 지원하는 PC 브라우저를 권장합니다. 처음 실행할 때는 모형과 지형을 불러오고 조명을 준비하는 시간이 필요합니다.

- **풍경 감상**에서 네 곳의 전망과 하루의 시간을 선택하고 사진을 PNG로 저장할 수 있습니다.
- **태백역에서 시작**하면 할아버지의 안전등을 찾아가는 이야기가 시작됩니다. 계절과 축제를 선택해 행사장에서 출발할 수도 있습니다.
- WASD로 이동하고 E로 상호작용합니다. F는 승하차, M은 지도, V는 시점 변경, K는 빠른 저장, Esc는 메뉴입니다.
- 진행 상황은 이 브라우저에 저장됩니다. 로컬 실행판과 웹 버전은 저장 공간이 다릅니다.

![태백의 아침](previews/dawn.jpg)

## 자료 출처와 조건

- 도로, 하천, 철도, 시설: © OpenStreetMap 기여자, ODbL 1.0 (https://www.openstreetmap.org/copyright)
- 건물 약 6,070채의 윤곽, 층수, 높이, 구조, 용도, 사용승인 연도: 국토교통부 GIS건물통합정보 (AL_D010, 강원특별자치도, 2026-12). 다시 나눠 줄 때는 받은 곳의 이용 조건을 확인하세요.
- 가게 이름, 업종, 위치 약 1,790곳: 소상공인시장진흥공단 상가(상권)정보 (강원, 2026-09, 공공데이터포털). 간판에 맞게 이름을 다듬었고, 층 정보가 없는 곳은 업종으로 짐작했습니다.
- 위 자료에 없는 약 300채의 윤곽: © Overture Maps Foundation, ODbL 1.0 (https://overturemaps.org)
- 지붕색, 숲, 맨땅: Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0, 수정함
- 사진 질감: ambientCG(Plaster005, Concrete017, Asphalt015, Ground022, Grass004, Rock030, ScatteredLeaves001)와 Poly Haven(coral_stone_wall), CC0 1.0
- 지형: Terrain Tiles (SRTM 등)
- 사람 모형, 옷, 머리, 피부: MakeHuman 기본 자료, CC0 1.0 (http://www.makehumancommunity.org). 옷 색과 해상도를 고쳤습니다.
- 차와 주요 건물 모형: 직접 만들었습니다(Blender 5.1로 모델링과 음영 계산). 역, 시청, 문곡역, 문화예술회관, 시장, 황지연못은 공개된 사진(위키미디어 공용, 관광 안내 사진)을 눈으로 보고 만들었고 사진 자체는 들어 있지 않습니다. 차는 실제 차종을 그대로 옮긴 것이 아니라 국산차 급별 치수에 맞춘 창작 디자인입니다.
- 물리 엔진: Rapier 0.21 (@dimforge/rapier3d-compat), Apache-2.0 (`vendor/rapier-LICENSE.txt`)
- three.js: MIT (`vendor/three/LICENSE`)
- 글꼴: SIL Open Font License 1.1 (`fonts/LICENSE-*.txt`)

다른 사람에게 나눠 줄 때는 위 출처 표시를 남겨 주세요. `data/world.json`은 ODbL 자료를 가공한 것이라 같은 조건이 따라갑니다.

지도에 표시되는 이름은 건물 자료의 이름과 지번, 상가정보의 상호와 주소, 기관 누리집의 주소와 하나씩 맞춰 봤습니다(2026년 12월). 구역 이름은 가게 주소의 행정동에서 만들었습니다(`dong`).

재건축된 태백포레스트애시앙처럼 등록 자료보다 나중에 바뀐 곳은 공개된 위성·거리 사진을 눈으로 보고 손으로 고쳤습니다. 그 사진 자체는 들어 있지 않습니다.

층수가 등록되지 않은 건물의 층수, 외벽 마감, 지붕 모양, 간판의 색과 글씨, 가게 안 모습은 지어낸 것입니다.
