const version = '0.10.21';
const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + version;
const model = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
export class Camera {
  constructor(video, receive, failed, status=()=>{}) {
    Object.assign(this,{ video, receive, failed, status, closed: false, request: 0 });
  }
  async start() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(window.isSecureContext ? 'Camera support is unavailable in this browser.' : 'Camera requires HTTPS or localhost.');
      const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{
        facingMode:'user', width:{ideal:480}, height:{ideal:360}, frameRate:{ideal:24,max:30}
      }});
      if (this.closed) { stream.getTracks().forEach(t=>t.stop()); return; }
      this.stream = stream;
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', () => {
        if (!this.closed) this.fail(new Error('Camera disconnected.'));
      });
      this.video.srcObject = stream;
      this.status('Camera live · loading pose detection');
      await this.video.play();
      const {FilesetResolver,PoseLandmarker} = await import(base + '/vision_bundle.mjs');
      if (this.closed) return;
      const files = await FilesetResolver.forVisionTasks(base + '/wasm');
      if (this.closed) return;
      const create = delegate => PoseLandmarker.createFromOptions(files,{
        baseOptions: {modelAssetPath:model,delegate}, runningMode:'VIDEO',
        numPoses:1, minPoseDetectionConfidence:.55, minTrackingConfidence:.55
      });
      try { this.detector = await create('GPU'); }
      catch { if (!this.closed) this.detector = await create('CPU'); }
      if (this.closed) { this.detector?.close(); return; }
      this.status('Camera live');
      let next = 0, frame = -1;
      const loop = now => {
        if (this.closed) return;
        try {
          if (now >= next && this.video.readyState >= 2 && this.video.currentTime !== frame) {
            frame = this.video.currentTime;
            const before = performance.now();
            const result = this.detector.detectForVideo(this.video,now);
            const cost = performance.now() - before;
            next = now + Math.max(45,cost*2.4);
            this.receive(result.landmarks[0],now,this.video.videoWidth/this.video.videoHeight,cost);
          }
          this.request = requestAnimationFrame(loop);
        } catch (error) { this.fail(error); }
      };
      this.request = requestAnimationFrame(loop);
    } catch (error) { if (!this.closed) this.fail(error); }
  }
  fail(error) {
    this.stop();
    this.failed(error);
  }
  stop() {
    if (this.closed) return;
    this.closed = true;
    cancelAnimationFrame(this.request);
    this.stream?.getTracks().forEach(t=>t.stop());
    this.video.srcObject = null;
    this.detector?.close();
  }
}
