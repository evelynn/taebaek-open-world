# WebGPU로 태백 걷기

[WebGPU 시험판](https://evelynn.github.io/taebaek-open-world/?renderer=webgpu)에서 시작한 뒤 **Esc → 설정 → 3D 렌더러**를 열면 현재 상태를 볼 수 있습니다. **WebGPU · 3D 장면**이 표시되면 새 렌더러가 작동 중입니다. 지원되지 않는 환경이거나 어댑터 초기화에 실패하면 WebGL 2로 전환됩니다.

설정에서 선택하고 **저장 후 다시 시작**을 누르면 같은 브라우저에 렌더러 선택이 저장됩니다. 주소에 지정한 렌더러가 저장된 설정보다 우선합니다. [기존 화면으로 열기](https://evelynn.github.io/taebaek-open-world/?renderer=webgl)

## 같은 거리에서 비교

| WebGPU 시험판 | WebGL 2 |
|---|---|
| ![WebGPU로 그린 차량과 상가](previews/close/webgpu.jpg) | ![WebGL로 그린 차량과 상가](previews/close/side-v1.10.jpg) |

두 화면은 같은 카메라에서 맑은 날 오후 2시, 모바일 프리셋으로 촬영했습니다. GPU 가속을 소프트웨어로 모사한 Chromium에서 확인했습니다. 서로 그리는 효과와 패스가 달라 호출 수만으로 실기기 성능을 판단할 수 없습니다.

## 적용 범위

- 새 경로는 브라우저 WebGPU API와 wgpu-matrix 3.4.0을 씁니다. 실제 정점과 인덱스, 인스턴스 변환, 지형 높이, 간판 텍스처를 전달하고 WGSL로 그림자와 본 장면을 렌더링합니다.
- 기존 Three.js 장면과 카메라, 입력, 물리, 게임 상태와 저장 데이터를 공유합니다. 지형과 일부 자산 준비, 기존 반사·환경 데이터 생성 및 호환 모드 때문에 시작 시 WebGL 2도 필요합니다.
- WebGPU 모드는 SDR입니다. 건물 실내, 재질, 차량 광원, 물과 하늘 반사, 식생, 비와 눈의 표현이 다릅니다. 기존 화면의 HDR, 시간 누적 안티앨리어싱, 블룸과 렌즈 효과 등은 WebGL 2에서 사용할 수 있습니다. 이 차이 때문에 첫 방문 시 기본값은 WebGL 2입니다.
- WebGPU를 선택하면 정적 메쉬의 CPU 사본을 보관합니다. 두 그래픽 API가 메모리를 함께 사용하므로 저사양 기기에서는 메모리 사용량이 늘어날 수 있습니다.

## 개발 환경에서 확인

모델과 설정 검사는 `node --test tests/*.test.mjs`로 실행합니다. Chromium 실행 경로를 CHROMIUM에 지정하고 Python Playwright 환경에서 `python3 tests/webgpu.py`를 실행하면 실제 지도 로딩, 운전과 보행, 메뉴, 사진 캡처, 크기 변경, 장치 손실과 WebGL 복귀를 검사합니다. 기존 그래픽과 HDR 경로는 `tests/graphics.py`와 `tests/hdr.py`로 확인합니다.
