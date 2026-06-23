import { useState } from "react";
// import { getChats, deleteChat } from "./cache";
import "./Sidebar.css";

// Brain/Logo Icon SVG Component
const BrainIcon = () => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path>
    <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
    <path d="M12 19v4"></path>
    <path d="M8 22h8"></path>
  </svg>
);

// Plus Icon SVG Component
const PlusIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="12" y1="5" x2="12" y2="19"></line>
    <line x1="5" y1="12" x2="19" y2="12"></line>
  </svg>
);


// Grid/Apps Icon
const GridIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7"></rect>
    <rect x="14" y="3" width="7" height="7"></rect>
    <rect x="14" y="14" width="7" height="7"></rect>
    <rect x="3" y="14" width="7" height="7"></rect>
  </svg>
);

// Cube/GPTs Icon
const CubeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 16 12 21 3 16"></polyline>
    <polyline points="3 8 12 3 21 8"></polyline>
    <line x1="12" y1="21" x2="12" y2="3"></line>
  </svg>
);

// Chevron Right Icon
const ChevronRightIcon = ({ rotated }) => (
  <svg 
    width="16" 
    height="16" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round"
    style={{ transform: rotated ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
  >
    <polyline points="9 18 15 12 9 6"></polyline>
  </svg>
);

// Trash/Delete Icon
// const TrashIcon = () => (
//   <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
//     <polyline points="3 6 5 6 21 6"></polyline>
//     <path d="m19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
//   </svg>
// );

export default function Sidebar({ isOpen, onToggle, onNewChat, onLoadChat, currentChatId,sessions }) {
  const [projectsExpanded, setProjectsExpanded] = useState(false);
  const [chatsExpanded, setChatsExpanded] = useState(true);
  // const [chats, setChats] = useState([]);

//   useEffect(() => {
//   const savedChats = getChats();
//   setChats(savedChats);
// }, []);

  // useEffect(() => {
  //   // Load chats from cache
  //   const loadChats = () => {
  //     const savedChats = getChats();
  //     setChats(savedChats);
  //   };

  //   loadChats();
    
  //   // Refresh chats when sidebar opens
  //   if (isOpen) {
  //     loadChats();
  //   }
  // }, [isOpen]);

  // const handleDeleteChat = (e, chatId) => {
  //   e.stopPropagation();
  //   deleteChat(chatId);
  //   setChats(getChats());
  // };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  return (
    <>
      {/* Sidebar Overlay */}
      {isOpen && <div className="sidebar-overlay" onClick={onToggle}></div>}

      {/* Sidebar */}
      <div className={`sidebar ${isOpen ? "sidebar-open" : ""}`}>
        {/* Logo Section */}
        <div className="sidebar-logo">
          <div className="logo-icon">
            <BrainIcon />
          </div>
        </div>

        {/* New Chat Button */}
        <div className="sidebar-new-chat">
          <button className="new-chat-button" onClick={onNewChat}>
            <PlusIcon />
            <span>New chat</span>
          </button>
        </div>

        {/* Navigation Items */}
        <div className="sidebar-nav">
          
          <button
  className="nav-item"
  onClick={() => window.location.href = "/chatbot/user-guide"}
>
  <span>📘 User Guide</span>
</button>
        </div>

        {/* Expandable Sections */}
        <div className="sidebar-sections">
          <button 
            className="section-header" 
            onClick={() => setProjectsExpanded(!projectsExpanded)}
          >
            <span>Projects</span>
            <ChevronRightIcon />
          </button>
          
          <button 
            className="section-header" 
            onClick={() => setChatsExpanded(!chatsExpanded)}
          >
            <span>Your chats</span>
            <ChevronRightIcon rotated={chatsExpanded} />
          </button>
          
          {chatsExpanded && (
            <div className="chat-list">
              {sessions.length === 0 ? (
                <div className="chat-list-empty">No chats yet</div>
              ) : (
                sessions.map((chat) => (
  <div
    key={chat.id}
    className={`chat-item ${
      currentChatId === chat.id ? "active" : ""
    }`}
    onClick={() => onLoadChat && onLoadChat(chat)}
  >
    <span className="chat-item-title">
      Session {chat.id?.slice(0, 8)}
    </span>

    <div className="chat-item-meta">
      <span className="chat-item-date">
        {formatDate(
  (chat.lastUpdateTime || Date.now() / 1000) * 1000
)}
      </span>
    </div>
  </div>
))
              )}
            </div>
          )}
        </div>
        {/* Bottom User Section */}
<div
  style={{
    marginTop: "auto",
    padding: "16px",
    borderTop: "1px solid rgba(255,255,255,0.08)",
  }}
>
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
      }}
    >
      <div
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          background: "#5B5CE2",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
          fontWeight: "600",
          fontSize: "14px",
        }}
      >
        {(localStorage.getItem("user_id") || "U")
          .charAt(0)
          .toUpperCase()}
      </div>

      <div>
        <div
          style={{
            fontSize: "14px",
            fontWeight: "600",
          }}
        >
          {localStorage.getItem("user_id") || "User"}
        </div>

        <div
          style={{
            fontSize: "12px",
            opacity: 0.7,
          }}
        >
          Logged In
        </div>
      </div>
    </div>

    <button
      onClick={() => {
        localStorage.clear();
        window.location.href = "/chatbot/login";
      }}
      style={{
        border: "none",
        background: "transparent",
        color: "#ff6b6b",
        cursor: "pointer",
        fontSize: "13px",
        fontWeight: "600",
      }}
    >
      Logout
    </button>
  </div>
</div>
      </div>
    </>
  );
}
