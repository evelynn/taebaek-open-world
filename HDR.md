# 태백 오픈월드 v1.12.0 · HDR 화면 출력

## 화면에서 확인하기

1. 기기에서 HDR을 활성화하고 [태백 오픈월드](https://evelynn.github.io/taebaek-open-world/)를 연다. **Esc → 설정 → HDR 출력** 아래에 현재 출력 상태가 표시된다. **F3** 성능 표시에서도 HDR과 SDR을 구분할 수 있다.
2. **T**에서 밤 9시와 비를 선택한 뒤 밝은 간판, 전조등과 젖은 노면이 함께 보이는 곳에서 멈춘다. 낮에는 태양 근처 구름의 밝은 가장자리나 차량의 반사광을 비교하기 좋다.
3. **자동**과 **끄기**를 번갈아 선택한다. 차체와 아스팔트의 중간 밝기는 유지되고, 강한 광원에는 추가 밝기와 색 차이가 나타난다. 눈부심이 크면 **은은하게**를 선택한다.

| 설정 | 기준 흰색을 1로 둔 선형 출력 상한 |
|---|---|
| 자동 · 기본값 | 4 |
| 은은하게 | 2 |
| 끄기 | 1 · 기존 SDR |

상한은 게임이 요청하는 출력 값이다. 실제 밝기는 디스플레이, 운영체제의 HDR 설정과 브라우저의 색 관리에 따라 달라진다. 선택은 같은 브라우저에 저장한다. 화면을 옮겨 HDR 감지 결과가 바뀌면 출력 경로를 다시 선택한다. WebGPU 초기화나 표시가 실패하면 SDR로 복귀한다. 사진 앨범, 저장 슬롯의 미리보기와 풍경 사진 PNG는 호환성을 위해 SDR로 저장한다.

## WebGPU로 시작한 경우

[WebGPU 모드](https://evelynn.github.io/taebaek-open-world/?renderer=webgpu)는 `js/gpuPost.js`에서 16비트 부동소수점 렌더 타깃과 같은 장치의 확장 밝기 캔버스를 사용한다. WebGL 캔버스 복사와 밝기 압축을 생략한다. HDR 상태에서 사진을 찍으면 별도 SDR 캔버스에 출력한다. `tests/webgpu.py`는 HDR 감지 결과를 모의해 확장 출력 구성, SDR 사진과 화면 전환을 검사한다. 패널의 휘도는 측정하지 않는다.

## WebGL 2로 시작한 경우

- `js/render.js`는 노출과 화이트 밸런스를 적용한 색을 필름 곡선 직전에 보존한다. 선형 RGB 중 가장 밝은 채널이 0.72를 넘을 때부터 원래 색 비율을 따라 밝기를 점차 늘린다. 암부와 중간톤에는 기존 색보정을 사용한다. HDR에서도 페이드와 화면 가장자리 효과가 적용된다.
- `js/hdr.js`는 화면이 `(dynamic-range: high)` 조건을 만족하면 WebGPU를 확인한다. 실제 캔버스 구성이 `rgba16float`와 `toneMapping.mode = extended`를 지원할 때만 전환한다. 선형 sRGB를 우선 사용하며, 일반 sRGB만 지원하는 브라우저에서는 출력 셰이더에서 전달 함수를 적용한다.
- WebGL2와 WebGPU 사이에서 캔버스 복사가 8비트로 제한되는 경우를 고려해, 밝기를 제곱근으로 압축하고 RGB의 하위 2비트씩을 알파에 담는다. 각 채널에 768단계가 있으며 RGB는 항상 알파 이하다. WebGPU에서 원래 밝기 범위로 복원해 16비트 부동소수점 캔버스에 출력한다. 중간 전송 과정에 양자화가 있으므로 전 구간이 무손실 16비트인 것은 아니다.
- 게임이 실행되는 동안 픽셀을 자바스크립트로 읽지 않는다. HDR에서만 프레임 복사와 전체 화면 그리기 1회를 추가한다. 기기별 브라우저의 복사 비용이 다르므로 성능이 떨어지면 HDR을 끌 수 있다. SDR에서는 별도 WebGPU 장치나 출력 텍스처를 생성하지 않는다.
- 입력은 기존 게임 캔버스에서 처리한다. HDR 출력 레이어는 마우스와 터치를 가로채지 않으며, 지도·메뉴·HUD는 기존 색을 유지한다.

## 검증

`tests/hdr.py`는 테스트에 한해 화면 감지 결과를 지정한다. 실제 WebGL2 테스트 패턴을 그려 WebGPU로 전송하고 출력 텍스처를 직접 읽는다. 아래 값은 Chromium 158 SwiftShader에서 얻은 빨강 채널의 선형 상대 밝기다.

| 테스트 패턴 | 중간톤 | 밝은 부분 | 강한 반사 | 가장 밝은 광원 |
|---|---:|---:|---:|---:|
| 자동 | 0.201 | 0.876 | 2.086 | 3.643 |
| 은은하게 | 0.201 | 0.852 | 1.299 | 1.824 |

Chromium 131의 일반 sRGB 출력 경로에서도 기준 흰색 초과, 광원 색상 순서, 캔버스 크기 변경, 화면 전환 중 초기화 취소와 장치 손실 복구를 확인했다. SDR 저장 표본 4개는 HDR을 켜기 전과 같았다. 실물 HDR 패널의 최대 휘도나 색 정확도, 실제 GPU의 프레임 비용은 측정하지 않았다.

Python Playwright와 호환 Chromium을 설치하고 CHROMIUM 환경 변수에 브라우저 실행 경로를 지정하면 다음 검사를 실행할 수 있다. 소프트웨어 GPU 실행 옵션은 테스트에만 사용한다.

```sh
node --test tests/*.test.mjs
python3 tests/graphics.py
python3 tests/hdr.py
HDR_TEST_SRGB=1 python3 tests/hdr.py
PRESETS=mobile python3 tests/smoke.py
```

[Chrome WebGPU HDR 설명](https://developer.chrome.com/blog/new-in-webgpu-129?hl=ko) · [WebGPU 캔버스 구성](https://www.w3.org/TR/webgpu/#canvas-configuration) · [화면의 다이내믹 레인지 감지](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/dynamic-range)
