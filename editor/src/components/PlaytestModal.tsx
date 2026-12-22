import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug,
  FastForward,
  History,
  Maximize2,
  Play,
  RotateCcw,
  Save,
  Settings,
  X,
} from 'lucide-react';
import { resolveBeatScene } from '../engine/beatUtils';
import { inferAudioMood, soundEngine } from '../engine/soundEngine';
import {
  applyEffects,
  buildInitialVarMap,
  evaluateConditionList,
  interpolateText,
  VarMap,
} from '../engine/expressionEval';
import { StoryNode, StoryProject } from '../types/story';
import { StageCanvas } from './StageCanvas';

interface PlaytestModalProps {
  project: StoryProject;
  initialNodeId?: string;
  onClose: () => void;
  onJumpToEdit: (nodeId: string) => void;
}

interface HistorySnapshot {
  nodeId: string;
  beatIdx: number;
  vars: VarMap;
  speaker?: string;
  text?: string;
  choicePicked?: string;
}

const SAVE_SLOT_KEY = 'zato_branch_playtest_quicksave_v1';

export const PlaytestModal: React.FC<PlaytestModalProps> = ({
  project,
  initialNodeId,
  onClose,
  onJumpToEdit,
}) => {
  const startId =
    initialNodeId && project.nodes[initialNodeId]
      ? initialNodeId
      : project.startNodeId;

  const resolveConditionRoute = useCallback(
    (
      nodeId: string | null,
      vars: VarMap
    ): { node: StoryNode | null; vars: VarMap; trace: string[] } => {
      let curId = nodeId;
      let curVars = vars;
      const trace: string[] = [];
      let safety = 0;

      while (curId && project.nodes[curId] && safety < 32) {
        safety++;
        const node = project.nodes[curId];
        curVars = applyEffects(node.onEnterEffects, curVars, project.variables);
        if (node.type !== 'condition') {
          return { node, vars: curVars, trace };
        }
        trace.push(`条件路由 [${node.label}]`);
        let nextId: string | null = null;
        for (const br of node.conditionBranches) {
          if (evaluateConditionList(br, curVars, project.variables)) {
            nextId = br.targetNodeId;
            break;
          }
        }
        curId = nextId;
      }
      return { node: null, vars: curVars, trace };
    },
    [project.nodes, project.variables]
  );

  const initState = useMemo(() => {
    const baseVars = buildInitialVarMap(project.variables);
    return resolveConditionRoute(startId, baseVars);
  }, [startId, project.variables, resolveConditionRoute]);

  const [currentNode, setCurrentNode] = useState<StoryNode | null>(initState.node);
  const [beatIdx, setBeatIdx] = useState(0);
  const [vars, setVars] = useState<VarMap>(initState.vars);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [revealedChars, setRevealedChars] = useState(0);
  const [showBacklog, setShowBacklog] = useState(false);
  const [showDebug, setShowDebug] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [autoMode, setAutoMode] = useState(false);
  const [skipMode, setSkipMode] = useState(false);
  const [speedMul, setSpeedMul] = useState(1);
  const [toast, setToast] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);

  const {
    scene: activeScene,
    beat: activeBeat,
    totalBeats,
  } = useMemo(() => {
    if (!currentNode || currentNode.type === 'title') {
      return { scene: null, beat: null, totalBeats: 1 };
    }
    const res = resolveBeatScene(currentNode.sceneData, beatIdx);
    return { scene: res.scene, beat: res.beat, totalBeats: res.totalBeats };
  }, [currentNode, beatIdx]);

  const resolvedDialogue = useMemo(() => {
    if (!currentNode || currentNode.type === 'title' || !activeScene) return '';
    return interpolateText(
      activeScene.dialogueText,
      vars,
      project.variables
    );
  }, [currentNode, activeScene, vars, project.variables]);

  // Audio mood & cleanup for playtest session
  useEffect(() => {
    return () => {
      soundEngine.stopMood();
    };
  }, []);

  useEffect(() => {
    if (!currentNode) return;
    if (currentNode.type === 'title') {
      soundEngine.playCinemaSfx('glitch_hit');
      return;
    }
    const contamVar = project.variables.find((v) => v.name === 'Contamination');
    const contam = contamVar ? Number(vars[contamVar.id] ?? 0) : 0;
    const mood = inferAudioMood(
      currentNode.id,
      activeBeat?.cueNote,
      activeScene?.dateText,
      contam
    );
    soundEngine.setMood(mood);
  }, [currentNode, beatIdx, activeBeat, activeScene, vars, project.variables]);

  // Typewriter reveal timer
  useEffect(() => {
    if (!currentNode || currentNode.type === 'title' || !activeScene) return;
    if (!activeScene.dialogueEnabled) {
      setRevealedChars(resolvedDialogue.length);
      return;
    }
    setRevealedChars(0);
    const total = resolvedDialogue.length;
    if (total === 0) return;

    const charsPerSec = Math.max(8, activeScene.typeSpeed * speedMul);
    const intervalMs = Math.max(14, Math.round(1000 / charsPerSec));
    const timer = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= total) {
          window.clearInterval(timer);
          return total;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [currentNode, beatIdx, activeScene, resolvedDialogue, speedMul]);

  const isTyping =
    currentNode !== null &&
    currentNode.type !== 'title' &&
    activeScene !== null &&
    activeScene.dialogueEnabled &&
    revealedChars < resolvedDialogue.length;

  const isAtFinalBeat =
    currentNode === null ||
    currentNode.type === 'title' ||
    beatIdx >= totalBeats - 1;

  const pushToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2000);
  };

  const enterNode = useCallback(
    (
      nextTargetId: string | null,
      nextVars: VarMap,
      choicePicked?: string
    ) => {
      if (currentNode) {
        setHistory((h) => [
          ...h,
          {
            nodeId: currentNode.id,
            beatIdx,
            vars,
            speaker:
              currentNode.type === 'title'
                ? `章节 ${currentNode.titleData.episode}`
                : activeScene?.nameplateEnabled
                ? activeScene.speakerName
                : '',
            text:
              currentNode.type === 'title'
                ? currentNode.titleData.title
                : resolvedDialogue,
            choicePicked,
          },
        ]);
      }

      const routed = resolveConditionRoute(nextTargetId, nextVars);
      setCurrentNode(routed.node);
      setBeatIdx(0);
      setVars(routed.vars);
      if (
        !routed.node ||
        (routed.node.choices.length > 0 &&
          (!routed.node.sceneData.beats || routed.node.sceneData.beats.length <= 1)) ||
        routed.node.type === 'ending'
      ) {
        setSkipMode(false);
      }
    },
    [currentNode, beatIdx, vars, activeScene, resolvedDialogue, resolveConditionRoute]
  );

  const handleStageAdvance = useCallback(() => {
    if (!currentNode || showBacklog || showSettings) return;
    soundEngine.unlock();
    if (isTyping) {
      setRevealedChars(resolvedDialogue.length);
      return;
    }
    soundEngine.playUi('advance');
    if (currentNode.type !== 'title' && beatIdx < totalBeats - 1) {
      setHistory((h) => [
        ...h,
        {
          nodeId: currentNode.id,
          beatIdx,
          vars,
          speaker: activeScene?.nameplateEnabled ? activeScene.speakerName : '',
          text: resolvedDialogue,
        },
      ]);
      setBeatIdx((b) => b + 1);
      return;
    }
    if (currentNode.type === 'ending') return;
    if (currentNode.type === 'scene' && currentNode.choices.length > 0) return; // wait for player choice
    if (currentNode.nextNodeId) {
      enterNode(currentNode.nextNodeId, vars);
    }
  }, [
    currentNode,
    isTyping,
    resolvedDialogue,
    beatIdx,
    totalBeats,
    vars,
    activeScene,
    enterNode,
    showBacklog,
    showSettings,
  ]);

  const handlePickChoice = (choiceId: string) => {
    if (!currentNode) return;
    const ch = currentNode.choices.find((c) => c.id === choiceId);
    if (!ch) return;
    const unlocked = evaluateConditionList(ch, vars, project.variables);
    if (!unlocked) return;
    soundEngine.unlock();
    soundEngine.playUi('choice');
    const updatedVars = applyEffects(ch.effects, vars, project.variables);
    enterNode(ch.targetNodeId, updatedVars, interpolateText(ch.text, vars, project.variables));
  };

  const handleRollback = () => {
    if (history.length === 0) {
      pushToast('已经是起点，无法继续返回');
      return;
    }
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setVars(last.vars);
    setCurrentNode(project.nodes[last.nodeId] ?? null);
    setBeatIdx(last.beatIdx ?? 0);
    setAutoMode(false);
    setSkipMode(false);
  };

  const handleQuickSave = () => {
    if (!currentNode) return;
    try {
      localStorage.setItem(
        SAVE_SLOT_KEY,
        JSON.stringify({
          projectId: project.id,
          nodeId: currentNode.id,
          beatIdx,
          vars,
          history,
        })
      );
      pushToast('已快速存档');
    } catch {
      pushToast('存档失败');
    }
  };

  const handleQuickLoad = () => {
    try {
      const raw = localStorage.getItem(SAVE_SLOT_KEY);
      if (!raw) {
        pushToast('暂无快速存档');
        return;
      }
      const data = JSON.parse(raw);
      if (data.nodeId && project.nodes[data.nodeId]) {
        setCurrentNode(project.nodes[data.nodeId]);
        setBeatIdx(data.beatIdx ?? 0);
        setVars(data.vars || buildInitialVarMap(project.variables));
        setHistory(data.history || []);
        pushToast('已读取快速存档');
      } else {
        pushToast('存档节点已不存在');
      }
    } catch {
      pushToast('读档失败');
    }
  };

  const handleRestart = () => {
    const baseVars = buildInitialVarMap(project.variables);
    const routed = resolveConditionRoute(project.startNodeId, baseVars);
    setCurrentNode(routed.node);
    setBeatIdx(0);
    setVars(routed.vars);
    setHistory([]);
    setAutoMode(false);
    setSkipMode(false);
  };

  // Auto / Skip timers
  useEffect(() => {
    if (!currentNode || showBacklog || showSettings) return;
    const hasChoices =
      isAtFinalBeat && currentNode.type === 'scene' && currentNode.choices.length > 0;
    const isEnd =
      isAtFinalBeat &&
      (currentNode.type === 'ending' || (!hasChoices && !currentNode.nextNodeId));
    if (hasChoices || isEnd) return;

    if (skipMode) {
      const t = window.setTimeout(() => {
        if (currentNode.type !== 'title' && beatIdx < totalBeats - 1) {
          setBeatIdx((b) => b + 1);
        } else if (currentNode.nextNodeId) {
          enterNode(currentNode.nextNodeId, vars);
        }
      }, 150);
      return () => window.clearTimeout(t);
    }

    if (autoMode && !isTyping) {
      const t = window.setTimeout(() => {
        handleStageAdvance();
      }, 1500);
      return () => window.clearTimeout(t);
    }
  }, [
    currentNode,
    beatIdx,
    totalBeats,
    isAtFinalBeat,
    skipMode,
    autoMode,
    isTyping,
    vars,
    enterNode,
    handleStageAdvance,
    showBacklog,
    showSettings,
  ]);

  // Space / Enter shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showBacklog) setShowBacklog(false);
        else if (showSettings) setShowSettings(false);
        else onClose();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleStageAdvance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStageAdvance, onClose, showBacklog, showSettings]);

  const showChoices =
    currentNode &&
    isAtFinalBeat &&
    currentNode.type === 'scene' &&
    currentNode.choices.length > 0 &&
    !isTyping;

  const isDeadEnd =
    currentNode &&
    isAtFinalBeat &&
    currentNode.type !== 'ending' &&
    currentNode.choices.length === 0 &&
    !currentNode.nextNodeId;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        background: '#040404',
        zIndex: 120,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Player Control Bar */}
      <div
        style={{
          height: 46,
          padding: '0 16px',
          borderBottom: '1px solid #222',
          background: '#080808',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="mono" style={{ fontSize: 12, color: '#fff' }}>
            {project.title} · 播放器
          </span>
          {currentNode && (
            <span className="mono" style={{ fontSize: 11, color: '#777', border: '1px solid #262626', padding: '1px 7px' }}>
              {currentNode.label}
              {currentNode.type !== 'title' && totalBeats > 1
                ? ` (${beatIdx + 1}/${totalBeats})`
                : ''}
            </span>
          )}
          {toast && (
            <span className="mono" style={{ fontSize: 11, color: '#76b88e' }}>
              [{toast}]
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={handleRollback}
          >
            <RotateCcw size={12} /> 返回
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={() => setShowBacklog((v) => !v)}
          >
            <History size={12} /> 日志 ({history.length})
          </button>
          <button
            type="button"
            className={`zato-btn ${autoMode ? 'zato-btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={() => {
              setAutoMode((v) => !v);
              setSkipMode(false);
            }}
          >
            <Play size={12} /> 自动
          </button>
          <button
            type="button"
            className={`zato-btn ${skipMode ? 'zato-btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={() => {
              setSkipMode((v) => !v);
              setAutoMode(false);
            }}
          >
            <FastForward size={12} /> 快进
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={handleQuickSave}
          >
            <Save size={12} /> 快存
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={handleQuickLoad}
          >
            快取
          </button>
          <button
            type="button"
            className={`zato-btn ${showDebug ? 'zato-btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={() => setShowDebug((v) => !v)}
          >
            <Bug size={12} /> 变量监视
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings size={12} />
          </button>
          <button
            type="button"
            className="zato-btn"
            style={{ fontSize: 12, padding: '4px 9px' }}
            onClick={() => {
              if (!document.fullscreenElement) {
                containerRef.current?.requestFullscreen?.().catch(() => {});
              } else {
                document.exitFullscreen?.().catch(() => {});
              }
            }}
          >
            <Maximize2 size={12} /> 全屏
          </button>
          <button
            type="button"
            className="zato-btn zato-btn-danger"
            style={{ fontSize: 12, padding: '4px 10px' }}
            onClick={onClose}
          >
            <X size={13} /> 退出
          </button>
        </div>
      </div>

      {/* Main Playtest Area + Optional Debug Drawer */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            position: 'relative',
            background: '#030303',
          }}
        >
          {currentNode ? (
            <div
              onClick={handleStageAdvance}
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: 'calc((100vh - 96px) * 16 / 9)',
                border: '1px solid #262626',
                cursor:
                  showChoices || currentNode.type === 'ending'
                    ? 'default'
                    : 'pointer',
                userSelect: 'none',
              }}
            >
              {currentNode.type === 'title' ? (
                <StageCanvas mode="title" titleData={currentNode.titleData} />
              ) : (
                <StageCanvas
                  mode="scene"
                  sceneData={activeScene ?? currentNode.sceneData}
                  project={project}
                  revealedChars={revealedChars}
                  resolvedText={resolvedDialogue}
                />
              )}

              {activeBeat?.cueNote && (
                <div
                  className="mono"
                  style={{
                    position: 'absolute',
                    top: 12,
                    left: 14,
                    maxWidth: '75%',
                    background: 'rgba(8, 8, 8, 0.85)',
                    border: '1px solid #3c3c3c',
                    color: '#d6b66f',
                    padding: '3px 9px',
                    fontSize: 11,
                    pointerEvents: 'none',
                  }}
                >
                  {activeBeat.cueNote}
                </div>
              )}

              {/* Interactive Choice Overlay */}
              {showChoices && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: 0,
                    bottom: '32%',
                    background: 'rgba(0, 0, 0, 0.2)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: 10,
                    padding: '0 12%',
                  }}
                >
                  {currentNode.choices.map((ch, idx) => {
                    const unlocked = evaluateConditionList(
                      ch,
                      vars,
                      project.variables
                    );
                    if (!unlocked && ch.hideWhenLocked) return null;
                    const text = interpolateText(ch.text, vars, project.variables);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => handlePickChoice(ch.id)}
                        style={{
                          width: '100%',
                          maxWidth: 560,
                          padding: '11px 18px',
                          background: unlocked ? 'rgba(8, 8, 8, 0.94)' : 'rgba(18, 18, 18, 0.8)',
                          border: unlocked ? '1px solid #e5e5e5' : '1px solid #444',
                          color: unlocked ? '#f4f4f4' : '#777',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: 15,
                          textAlign: 'left',
                        }}
                      >
                        <span>
                          <span className="mono" style={{ color: '#d6b66f', marginRight: 10 }}>
                            [0{idx + 1}]
                          </span>
                          {text}
                        </span>
                        {!unlocked && (
                          <span className="mono" style={{ fontSize: 11, color: '#cf6a6a' }}>
                            [锁定: {ch.lockedHint || '条件未满足'}]
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Ending Bar */}
              {currentNode.type === 'ending' && isAtFinalBeat && !isTyping && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    top: 18,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'rgba(8, 8, 8, 0.95)',
                    border: '1px solid #cf6a6a',
                    padding: '12px 22px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 18,
                    boxShadow: '0 10px 30px rgba(0,0,0,0.8)',
                  }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 12, color: '#cf6a6a' }}>
                      {currentNode.endingCode || 'THE END'}
                    </div>
                    <div style={{ fontSize: 13, color: '#e5e5e5', marginTop: 2 }}>
                      {currentNode.endingSummary}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="zato-btn zato-btn-primary"
                    onClick={handleRestart}
                  >
                    重新开始
                  </button>
                </div>
              )}

              {/* Dead-End Notice */}
              {isDeadEnd && !isTyping && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: 'absolute',
                    top: 16,
                    right: 16,
                    background: 'rgba(10,10,10,0.92)',
                    border: '1px solid #d6b66f',
                    padding: '8px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 12,
                  }}
                >
                  <span style={{ color: '#d6b66f' }}>分支尚未连接后续节点</span>
                  <button
                    type="button"
                    className="zato-btn"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={handleRestart}
                  >
                    回到起点
                  </button>
                </div>
              )}

              {/* Click hint for title or finished linear dialogue */}
              {!isTyping &&
                !showChoices &&
                !(currentNode.type === 'ending' && isAtFinalBeat) &&
                (!isAtFinalBeat || currentNode.nextNodeId) && (
                  <div
                    className="mono"
                    style={{
                      position: 'absolute',
                      right: 170,
                      bottom: 50,
                      fontSize: 11,
                      color: '#bbb',
                      pointerEvents: 'none',
                    }}
                  >
                    ▼ 点击继续
                  </div>
                )}
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: '#888' }}>
              <div>未找到可执行的目标节点</div>
              <button
                type="button"
                className="zato-btn"
                style={{ marginTop: 12 }}
                onClick={handleRestart}
              >
                返回作品起点
              </button>
            </div>
          )}

          {/* Backlog Overlay */}
          {showBacklog && (
            <div
              onClick={() => setShowBacklog(false)}
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(4,4,4,0.92)',
                padding: '32px 15%',
                overflowY: 'auto',
                zIndex: 10,
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  border: '1px solid #353535',
                  background: '#090909',
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid #242424',
                    paddingBottom: 10,
                  }}
                >
                  <span style={{ fontSize: 15 }}>对话日志</span>
                  <button
                    type="button"
                    className="zato-btn"
                    onClick={() => setShowBacklog(false)}
                  >
                    关闭
                  </button>
                </div>
                {history.length === 0 ? (
                  <div style={{ color: '#666', fontSize: 13 }}>暂无历史记录</div>
                ) : (
                  history.map((h, i) => (
                    <div
                      key={i}
                      style={{
                        borderBottom: '1px solid #1b1b1b',
                        paddingBottom: 8,
                      }}
                    >
                      {h.speaker && (
                        <div className="mono" style={{ fontSize: 11, color: '#bbb' }}>
                          [{h.speaker}]
                        </div>
                      )}
                      <div style={{ fontSize: 13, color: '#e2e2e2' }}>{h.text}</div>
                      {h.choicePicked && (
                        <div className="mono" style={{ fontSize: 11, color: '#d6b66f', marginTop: 3 }}>
                          ↳ 选择: {h.choicePicked}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Speed Settings Overlay */}
          {showSettings && (
            <div
              onClick={() => setShowSettings(false)}
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0,0,0,0.72)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 12,
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: 340,
                  border: '1px solid #3a3a3a',
                  background: '#0b0b0b',
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>播放设置</span>
                  <button type="button" onClick={() => setShowSettings(false)}>
                    <X size={14} />
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>逐字速度倍率</span>
                  <span className="mono">{speedMul}x</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {[0.75, 1, 2].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`zato-btn ${speedMul === m ? 'zato-btn-primary' : ''}`}
                      onClick={() => setSpeedMul(m)}
                    >
                      {m}x
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="zato-btn"
                  onClick={() => {
                    handleRestart();
                    setShowSettings(false);
                  }}
                >
                  重置进度并从头播放
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Variable & Node Debug Drawer */}
        {showDebug && (
          <aside
            style={{
              width: 280,
              borderLeft: '1px solid #252525',
              background: '#080808',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #222',
                paddingBottom: 8,
              }}
            >
              <span className="mono" style={{ fontSize: 12, color: '#ddd' }}>
                RUNTIME INSPECTOR
              </span>
              {currentNode && (
                <button
                  type="button"
                  className="zato-btn"
                  style={{ fontSize: 11, padding: '2px 7px' }}
                  onClick={() => onJumpToEdit(currentNode.id)}
                >
                  编辑此节点
                </button>
              )}
            </div>

            <div>
              <div className="mono" style={{ fontSize: 11, color: '#777', marginBottom: 6 }}>
                STORY VARIABLES ({project.variables.length})
              </div>
              {project.variables.length === 0 ? (
                <div style={{ fontSize: 12, color: '#555' }}>未定义变量</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {project.variables.map((v) => {
                    const val = vars[v.id] ?? v.initialValue;
                    return (
                      <div
                        key={v.id}
                        style={{
                          border: '1px solid #222',
                          background: '#0c0c0c',
                          padding: '6px 9px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 12, color: '#ddd' }}>{v.label}</div>
                          <div className="mono" style={{ fontSize: 10, color: '#6c6c6c' }}>
                            {v.name} · {v.type}
                          </div>
                        </div>
                        <span
                          className="mono"
                          style={{
                            fontSize: 12,
                            color:
                              typeof val === 'boolean'
                                ? val
                                  ? '#76b88e'
                                  : '#cf6a6a'
                                : '#d6b66f',
                          }}
                        >
                          {String(val)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ marginTop: 'auto', borderTop: '1px solid #1e1e1e', paddingTop: 10 }}>
              <button
                type="button"
                className="zato-btn"
                style={{ width: '100%', fontSize: 12 }}
                onClick={handleRestart}
              >
                <RotateCcw size={12} /> 重头试玩
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
