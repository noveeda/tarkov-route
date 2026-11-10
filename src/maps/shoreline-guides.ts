// 미션 ↔ 위키 사진 자동 매칭을 덮어쓰는 수동 표. 미션 id → 그 퀘스트 위키 사진 순번(guides.json images, 0부터).
// 자동 매칭이 틀렸거나 "이 퀘스트의 사진"(대체)으로 끝난 미션을 위키 캡션으로 확인하고 여기에 적는다. 적은 미션은 exact로 본다.
// 순번은 build:guides가 쇼어라인 부분만 남긴 갤러리 기준이다(2026-11-10 위키). 위키 갤러리가 바뀌면 다시 확인한다.
export const SHORELINE_GUIDE_OVERRIDES: Record<string, number[]> = {
  // Colleagues: 갤러리 순서(리조트, 코티지, 부두)가 미션 순서(리조트, 부두, 코티지)와 다르다.
  '5edab7d3cc183c769d778bc5': [1], // Health Resort → "Under the tail of the helicopter in front of the resort"
  '5edab8890880da21347b3826': [3], // pier → "In front of the office building at the pier"
  '5edab8e216d985118871ba18': [2], // cottages → "In the backyard of the locked cottage"
  // Eagle Eye: 미션 순서가 찾기 1, 디스크 2, 디스크 1, 찾기 2다.
  '5a3ba34286f7744eb240406a': [1], // first UAV crash site → "The first UAV …"
  '5a294f1686f774340c7b7e4a': [2, 4], // disk from the second drone → "The second UAV …", "Opened panel with disk"
  '5a27ffb186f774192932b3d5': [1, 4], // disk from the first drone → "The first UAV …", "Opened panel with disk"
  '5a3ba3b086f7745ab1081101': [2], // second UAV crash site → "The second UAV …"
  // Nostalgia: 미션 순서(앨범, 방)와 사진 순서(방 문, 앨범)가 반대다.
  '5d357e8786f7745b5e66a51a': [2], // photo album → "Photo album in the bottom drawer"
  '5d357e0e86f7745b3f307c56': [1, 0], // room → "Door to west wing room 303", 서관 지도
  // Needle in a Haystack: 미션 순서(공사장, 놀이터)와 사진 순서(놀이터, 공사장)가 반대다.
  '67a0bc8848d9d2cbd274ffd9': [2], // construction site → "The construction site"
  '67a0bc8ab12fe4b1baa60e4c': [1], // playground → "The playground"
  // Fishing Gear: 보트 사진 한 장을 세 미션이 같이 쓴다.
  '5a3ba11786f7742c9d4f5d29': [1, 0], // locate the boat → "The wanted rowboat", 지도
  '5a27d81a86f774472a6e0456': [1], // stash body armor in the boat
  '5a27d85286f77448d82084e7': [1], // stash multitool in the boat
  // Wet Job - Part 2
  '5a3ba97386f77459df27d10e': [0, 1], // fishermen's dwelling → "Island location marked on map"
  '5a281efe86f7745bc42005cc': [1], // fishing table → "The fishing table next to the house"
  // Wet Job - Part 3: 차 사진 한 장을 두 미션이 같이 쓴다.
  '5a3baa2586f7745b791b72fa': [1, 0], // locate the car → "The wanted car", 지도
  '6a5de9b9fee6abb95244f018': [1], // mark the car
  // I Need More Power
  '5a3ba62786f7742c9d4f5ee9': [0], // east wing → "220 east with generators"
  '5a3ba65f86f7743af1475f11': [1, 2], // west wing → "219 west with generators", 발코니에서 본 219
  // Tarkov-Style Diplomacy
  '5edabb0b0c502106f869bc03': [2, 1, 0], // surgery kit → "Surgery kit on top of the wardrobe", 건물, 지도
  '5edabbff0880da21347b382b': [5, 4, 3], // ophthalmoscope → "Ophthalmoscope inside the potted plant", 빌라, 지도
  // Small Business - Part 3(쇼어라인 부분)
  '666733e0c62a5c652f3c4b45': [2, 1, 0], // sunken village → "Stashing spot at the table", 교회, 지도
  '666733e3f2c2969cf600991b': [5, 4, 3], // east wing → "Stashing spot at the bathtub", 방 지도, 동관 지도
};
