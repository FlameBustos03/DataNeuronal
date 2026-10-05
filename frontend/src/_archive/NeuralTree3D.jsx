import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import * as THREE from 'three';

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 600px;
  background: linear-gradient(135deg, #08111f 0%, #0f172a 50%, #1a2a47 100%);
  border-radius: 16px;
  border: 1px solid #2a3f5f;
  overflow: hidden;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
`;

const Canvas = styled.canvas`
  width: 100%;
  height: 100%;
  display: block;
`;

const Info = styled.div`
  position: absolute;
  top: 20px;
  left: 20px;
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(30, 144, 255, 0.3);
  border-radius: 10px;
  padding: 16px;
  color: #e0e3ff;
  font-size: 12px;
  max-width: 250px;
  backdrop-filter: blur(10px);
  z-index: 10;
`;

const InfoTitle = styled.h4`
  color: #1e90ff;
  font-size: 14px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const NodeCount = styled.div`
  color: #9aa5c1;
  font-size: 11px;
  margin-bottom: 4px;
`;

const Controls = styled.div`
  position: absolute;
  bottom: 20px;
  right: 20px;
  display: flex;
  gap: 8px;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(30, 144, 255, 0.3);
  border-radius: 10px;
  padding: 12px;
`;

const Button = styled.button`
  background: rgba(30, 144, 255, 0.2);
  border: 1px solid rgba(30, 144, 255, 0.3);
  color: #e0e3ff;
  padding: 8px 12px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.3s ease;

  &:hover {
    background: rgba(30, 144, 255, 0.4);
    border-color: #1e90ff;
  }

  &:active {
    transform: scale(0.95);
  }
`;

export default function NeuralTreeVisualization() {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const nodesRef = useRef([]);
  const edgesRef = useRef([]);
  const [nodeCount, setNodeCount] = useState(0);
  const [isAnimating, setIsAnimating] = useState(true);

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = null;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      75,
      containerRef.current.clientWidth / containerRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.z = 50;

    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      alpha: true
    });
    renderer.setSize(containerRef.current.clientWidth, containerRef.current.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    rendererRef.current = renderer;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const pointLight = new THREE.PointLight(0x1e90ff, 1);
    pointLight.position.set(30, 30, 30);
    scene.add(pointLight);

    // Create neural tree structure
    const createNeuralTree = () => {
      const nodes = [];
      const levels = 5;
      const nodesPerLevel = [1, 3, 8, 16, 32];
      let nodeIndex = 0;
      let levelStartIndices = [];

      // First pass: create all nodes
      for (let level = 0; level < levels; level++) {
        levelStartIndices.push(nodeIndex);
        const levelY = level * 15 - levels * 7.5;
        const count = nodesPerLevel[level];

        for (let i = 0; i < count; i++) {
          const x = (i - count / 2) * (60 / (level + 1));
          const y = levelY;
          const z = Math.sin(nodeIndex * 0.5) * 20;

          // Create node
          const geometry = new THREE.SphereGeometry(1.5, 32, 32);
          const material = new THREE.MeshStandardMaterial({
            color: new THREE.Color().setHSL(nodeIndex / 100, 0.8, 0.6),
            emissive: new THREE.Color().setHSL(nodeIndex / 100, 0.8, 0.4),
            emissiveIntensity: 0.3
          });
          const node = new THREE.Mesh(geometry, material);
          node.position.set(x, y, z);
          node.userData = { level, index: i, nodeIndex };
          scene.add(node);
          nodes.push(node);
          nodeIndex++;
        }
      }

      // Second pass: create edges
      for (let level = 1; level < levels; level++) {
        const prevLevelStart = levelStartIndices[level - 1];
        const prevLevelCount = nodesPerLevel[level - 1];
        const currLevelStart = levelStartIndices[level];
        const currLevelCount = nodesPerLevel[level];

        for (let i = currLevelStart; i < currLevelStart + currLevelCount; i++) {
          const currNode = nodes[i];
          const connectTo = Math.max(1, Math.floor(prevLevelCount / 2));

          for (let j = 0; j < connectTo; j++) {
            const prevIdx = prevLevelStart + Math.floor((i - currLevelStart) * prevLevelCount / currLevelCount + j) % prevLevelCount;
            const prevNode = nodes[prevIdx];

            if (prevNode && currNode) {
              const geometry = new THREE.BufferGeometry();
              geometry.setAttribute(
                'position',
                new THREE.BufferAttribute(
                  new Float32Array([
                    prevNode.position.x, prevNode.position.y, prevNode.position.z,
                    currNode.position.x, currNode.position.y, currNode.position.z
                  ]),
                  3
                )
              );

              const material = new THREE.LineBasicMaterial({
                color: 0x1e90ff,
                transparent: true,
                opacity: 0.2,
                linewidth: 1
              });

              const line = new THREE.Line(geometry, material);
              scene.add(line);
            }
          }
        }
      }

      setNodeCount(nodes.length);
      return nodes;
    };

    nodesRef.current = createNeuralTree();

    // Animation loop
    let animationId;
    const animate = () => {
      animationId = requestAnimationFrame(animate);

      // Rotate scene
      scene.rotation.x += 0.0002;
      scene.rotation.y += 0.0005;

      // Pulse nodes
      nodesRef.current.forEach((node, idx) => {
        const scale = 1 + 0.3 * Math.sin(Date.now() * 0.001 + idx * 0.1);
        node.scale.set(scale, scale, scale);
        
        // Glow effect
        node.material.emissiveIntensity = 0.3 + 0.2 * Math.sin(Date.now() * 0.002 + idx);
      });

      renderer.render(scene, camera);
    };

    animate();

    // Handle resize
    const handleResize = () => {
      if (!containerRef.current) return;
      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationId);
      renderer.dispose();
    };
  }, []);

  const handleResetView = () => {
    if (sceneRef.current) {
      sceneRef.current.rotation.set(0, 0, 0);
    }
  };

  const handleToggleAnimation = () => {
    setIsAnimating(!isAnimating);
  };

  return (
    <Container ref={containerRef}>
      <Canvas ref={canvasRef} />
      
      <Info>
        <InfoTitle>🧠 Neural Tree</InfoTitle>
        <NodeCount>Nodos Activos: {nodeCount}</NodeCount>
        <NodeCount>Conexiones: {Math.floor(nodeCount * 1.5)}</NodeCount>
        <NodeCount>Profundidad: 5 capas</NodeCount>
      </Info>

      <Controls>
        <Button onClick={handleResetView}>🔄 Reiniciar</Button>
        <Button onClick={handleToggleAnimation}>
          {isAnimating ? '⏸️ Pausar' : '▶️ Reproducir'}
        </Button>
      </Controls>
    </Container>
  );
}
