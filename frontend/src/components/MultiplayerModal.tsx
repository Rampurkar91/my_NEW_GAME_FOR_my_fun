import React, { useState } from 'react';
import { Users, Copy, Check, Play, LogOut, MessageSquare, Crown, Wifi, X } from 'lucide-react';
import { MUMBAI_DISTRICTS } from '../data/districts';
import { EMERGENCY_VEHICLES, getVehicleById, VehicleCategoryId } from '../data/vehicles';
import { MultiplayerClient, MultiplayerRoomState } from '../network/multiplayerClient';

interface Props {
  mpClient: MultiplayerClient;
  room: MultiplayerRoomState | null;
  playerId: string;
  defaultCallsign: string;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<Props> = ({
  mpClient,
  room,
  playerId,
  defaultCallsign,
  onClose,
}) => {
  const [tab, setTab] = useState<'host' | 'join'>('host');
  const [callsign, setCallsign] = useState(defaultCallsign || 'Commander');
  const [joinCode, setJoinCode] = useState('');
  const [role, setRole] = useState<VehicleCategoryId>('medical');
  const [vehicleId, setVehicleId] = useState('ambulance_basic');
  const [levelNumber, setLevelNumber] = useState(1);
  const [districtId, setDistrictId] = useState('dadar');
  const [chatText, setChatText] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreateRoom = async () => {
    setErrorMsg('');
    setBusy(true);
    const res = await mpClient.createRoom({
      callsign,
      levelNumber,
      districtId,
      role,
      vehicleId,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not create multiplayer room.');
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      setErrorMsg('Please enter the 6-character room code shared by your host.');
      return;
    }
    setErrorMsg('');
    setBusy(true);
    const res = await mpClient.joinRoom({
      roomCode: joinCode,
      callsign,
      role,
      vehicleId,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to join room.');
    }
  };

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    mpClient.sendChat(chatText);
    setChatText('');
  };

  const isHost = room?.hostPlayerId === playerId;
  const meInRoom = room?.players.find((p) => p.playerId === playerId);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-lg">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <Users size={20} className="accent-cyan" /> Online Cooperative Multiplayer (WebSockets / Socket.IO)
            </h2>
            <p className="modal-subtitle">
              Host a rescue room with a unique Join Code or join friends across devices in real time
            </p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close multiplayer">
            <X size={18} />
          </button>
        </div>

        {!room ? (
          <div>
            <div className="tab-row">
              <button
                className={`tab-btn ${tab === 'host' ? 'active' : ''}`}
                onClick={() => {
                  setTab('host');
                  setErrorMsg('');
                }}
              >
                Host New Room
              </button>
              <button
                className={`tab-btn ${tab === 'join' ? 'active' : ''}`}
                onClick={() => {
                  setTab('join');
                  setErrorMsg('');
                }}
              >
                Join Friend&apos;s Code
              </button>
            </div>

            {errorMsg && <div className="alert-error">{errorMsg}</div>}

            <div className="mp-setup-grid">
              <div className="card-block">
                <label className="field-label">Your Responder Callsign</label>
                <input
                  className="input-full"
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  maxLength={24}
                  placeholder="e.g. Aarav"
                />

                <label className="field-label" style={{ marginTop: 12 }}>
                  Team Role Assignment
                </label>
                <div className="row-gap-xs" style={{ flexWrap: 'wrap' }}>
                  {(['medical', 'fire', 'police', 'disaster'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={`btn-secondary btn-xs ${role === r ? 'active-outline' : ''}`}
                      onClick={() => {
                        setRole(r);
                        const firstMatch = EMERGENCY_VEHICLES.find((v) => v.category === r);
                        if (firstMatch) setVehicleId(firstMatch.id);
                      }}
                    >
                      {r.toUpperCase()}
                    </button>
                  ))}
                </div>

                <label className="field-label" style={{ marginTop: 12 }}>
                  Assigned Emergency Vehicle
                </label>
                <select
                  className="input-full"
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                >
                  {EMERGENCY_VEHICLES.map((v) => (
                    <option key={v.id} value={v.id}>
                      [{v.category.toUpperCase()}] {v.name}
                    </option>
                  ))}
                </select>
              </div>

              {tab === 'host' ? (
                <div className="card-block">
                  <div className="eyebrow">HOST MISSION CONFIGURATION</div>
                  <label className="field-label">Campaign Mission Level (1–900)</label>
                  <input
                    type="number"
                    min={1}
                    max={900}
                    className="input-full"
                    value={levelNumber}
                    onChange={(e) => setLevelNumber(Math.max(1, Math.min(900, Number(e.target.value) || 1)))}
                  />

                  <label className="field-label" style={{ marginTop: 12 }}>
                    Mumbai District Sector
                  </label>
                  <select
                    className="input-full"
                    value={districtId}
                    onChange={(e) => setDistrictId(e.target.value)}
                  >
                    {MUMBAI_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <button
                    className="btn-primary full-w"
                    style={{ marginTop: 18 }}
                    disabled={busy}
                    onClick={handleCreateRoom}
                  >
                    <Wifi size={16} /> {busy ? 'Creating Room...' : 'Create Room & Generate Join Code'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleJoinRoom} className="card-block">
                  <div className="eyebrow">ENTER FRIEND&apos;S ROOM CODE</div>
                  <p className="muted-xs">
                    Paste the 6-character code generated by the host player to synchronize into their Mumbai emergency session.
                  </p>
                  <input
                    className="input-code"
                    placeholder="E.G. M8K4XP"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={8}
                  />
                  <button
                    type="submit"
                    className="btn-primary full-w"
                    style={{ marginTop: 14 }}
                    disabled={busy}
                  >
                    <Users size={16} /> {busy ? 'Connecting...' : 'Join Multiplayer Room'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          /* ACTIVE MULTIPLAYER LOBBY OR LIVE ROOM */
          <div className="mp-lobby-grid">
            <div className="card-block">
              <div className="room-code-banner">
                <div>
                  <div className="eyebrow">UNIQUE ROOM JOIN CODE</div>
                  <div className="room-code-big">{room.roomCode}</div>
                </div>
                <button className="btn-secondary btn-sm" onClick={handleCopyCode}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied!' : 'Copy Code'}
                </button>
              </div>

              <div className="row-between" style={{ marginTop: 12 }}>
                <div>
                  <strong>{room.missionTitle}</strong>
                  <div className="muted-xs">
                    Level {room.levelNumber} · {room.districtId.toUpperCase()} · Status: {room.status.toUpperCase()}
                  </div>
                </div>
                <span className="badge-pill">Team Score: {room.teamScore}</span>
              </div>

              <div className="eyebrow" style={{ marginTop: 14 }}>
                CONNECTED RESPONDERS ({room.players.length}/8)
              </div>
              <div className="col-gap-xs">
                {room.players.map((p) => (
                  <div key={p.playerId} className="player-row">
                    <div className="row-gap-sm">
                      {p.isHost && <Crown size={14} className="accent-amber" />}
                      <strong>{p.callsign}</strong>
                      {!p.connected && <span className="muted-xs">(Reconnecting...)</span>}
                    </div>
                    <div className="row-gap-xs">
                      <span className="badge-pill">{p.role.toUpperCase()}</span>
                      <span className="muted-xs">{getVehicleById(p.vehicleId).shortName}</span>
                      <span className="mono-sm">{p.score} pts</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Switch vehicle in lobby */}
              {meInRoom && (
                <div style={{ marginTop: 14 }}>
                  <label className="field-label">Your Assigned Vehicle</label>
                  <select
                    className="input-full"
                    value={meInRoom.vehicleId}
                    onChange={(e) => {
                      const v = getVehicleById(e.target.value);
                      mpClient.updateLoadout({ role: v.category, vehicleId: v.id });
                    }}
                  >
                    {EMERGENCY_VEHICLES.map((v) => (
                      <option key={v.id} value={v.id}>
                        [{v.category.toUpperCase()}] {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="row-gap-sm" style={{ marginTop: 16 }}>
                {isHost && room.status !== 'active' && (
                  <button
                    className="btn-primary"
                    style={{ flex: 1 }}
                    onClick={async () => {
                      await mpClient.startMission();
                      onClose();
                    }}
                  >
                    <Play size={16} /> Start Cooperative Mission
                  </button>
                )}
                {room.status === 'active' && (
                  <button className="btn-primary" style={{ flex: 1 }} onClick={onClose}>
                    Return to Live Co-Op City
                  </button>
                )}
                <button className="btn-danger" onClick={() => mpClient.leaveRoom()}>
                  <LogOut size={15} /> Leave
                </button>
              </div>
            </div>

            {/* Right: Team Tactical Radio Chat */}
            <div className="card-block" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="eyebrow">
                <MessageSquare size={13} style={{ verticalAlign: 'middle' }} /> TEAM RADIO &amp; DISPATCH FEED
              </div>
              <div className="chat-box">
                {room.chatLog.map((m) => (
                  <div key={m.id} className="chat-line">
                    <strong className="accent-cyan">{m.sender}:</strong> {m.text}
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendChat} className="row-gap-xs" style={{ marginTop: 8 }}>
                <input
                  className="input-full"
                  placeholder="Radio message to team..."
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                />
                <button type="submit" className="btn-secondary btn-sm">
                  Send
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
