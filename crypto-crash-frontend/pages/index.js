import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import io from "socket.io-client";

export default function Home() {
  const mountRef = useRef(null);
  const [multiplier, setMultiplier] = useState(1.0);
  const [running, setRunning] = useState(false);
  const [cashedOut, setCashedOut] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    // اتصال به سرور
    socketRef.current = io("http://localhost:5000");

    socketRef.current.on("multiplier", (data) => setMultiplier(parseFloat(data)));
    socketRef.current.on("crash", (data) => {
      setRunning(false);
      setCashedOut(false);
      alert("💥 انفجار در x" + data);
      createExplosion();
    });

    // Three.js
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1f);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
    camera.position.z = 5;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    mountRef.current.appendChild(renderer.domElement);

    const light = new THREE.PointLight(0x9d4edd, 1.5);
    light.position.set(0,5,5);
    scene.add(light);

    // موشک 3D
    const loader = new GLTFLoader();
    let rocket;
    loader.load("/models/rocket.glb", (gltf) => {
      rocket = gltf.scene;
      rocket.scale.set(0.5,0.5,0.5);
      rocket.position.y = -2;
      scene.add(rocket);
    });

    // Particle system برای انفجار
    const particleCount = 100;
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for(let i=0;i<particleCount*3;i++) positions[i]=(Math.random()-0.5)*5;
    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMaterial = new THREE.PointsMaterial({ color:0xff00ff, size:0.05 });
    const particleSystem = new THREE.Points(particles, particleMaterial);
    scene.add(particleSystem);

    const animate = function () {
      requestAnimationFrame(animate);
      if(rocket && running) rocket.position.y += 0.02 * multiplier;
      if(!running && cashedOut) particleSystem.rotation.y += 0.01;
      renderer.render(scene, camera);
    };
    animate();

    const createExplosion = () => {
      particleSystem.visible = true;
      setTimeout(()=>particleSystem.visible=false,1000);
    }

    return () => mountRef.current.removeChild(renderer.domElement);
  }, [running, cashedOut, multiplier]);

  const handleCashOut = () => {
    if(!running || cashedOut) return;
    setCashedOut(true);
    setRunning(false);
    socketRef.current.emit("cashout", { userId: "USER_ID" });
  };

  const handleStart = () => {
    setRunning(true);
    setCashedOut(false);
    socketRef.current.emit("startRound");
  };

  return (
    <div ref={mountRef} style={{width:"100vw",height:"100vh"}}>
      <div style={{
        position:"absolute",
        top:"20px",
        left:"50%",
        transform:"translateX(-50%)",
        fontSize:"48px",
        fontWeight:"800",
        color:"#9d4edd",
        textShadow:"0 0 25px #9d4edd"
      }}>x{multiplier.toFixed(2)}</div>

      <button onClick={handleStart} style={{
        position:"absolute", bottom:"20px", left:"50%", transform:"translateX(-50%)",
        padding:"18px 50px", borderRadius:"25px", fontSize:"20px", fontWeight:"700",
        background:"linear-gradient(90deg,#3a86ff,#4361ee)", color:"white", border:"none", cursor:"pointer",
        boxShadow:"0 0 30px rgba(67,97,238,0.6)"
      }}>🎯 شرط بندی</button>

      <button onClick={handleCashOut} style={{
        position:"absolute", bottom:"80px", left:"50%", transform:"translateX(-50%)",padding:"18px 50px", borderRadius:"25px", fontSize:"20px", fontWeight:"700",
        background:"linear-gradient(90deg,#00f5d4,#00bbf9)", color:"white", border:"none", cursor:"pointer",
        boxShadow:"0 0 30px rgba(0,245,212,0.6)"
      }}>💰 برداشت پول</button>
    </div>
  );
}