import React, { useState, useEffect, useRef } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";

import { firebaseService } from "../services/firebaseService";
import { Complaint, User, VolunteerEvent } from "../types";
import { CATEGORIES, STATUS_COLORS } from "../constants";
import { getCurrentPosition } from "../services/locationHelper";

// Fix for Google Maps global
declare var google: any;

export const AdminDashboard: React.FC = () => {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [sweepers, setSweepers] = useState<User[]>([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, completed: 0 });
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  const mapRef = useRef<HTMLDivElement>(null);
  const googleMap = useRef<any>(null);
  const markers = useRef<any[]>([]);

  // Event Form State
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventDesc, setEventDesc] = useState("");
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);

  // ==========================
  // LOGOUT
  // ==========================
  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  // ==========================
  // DATA SUBSCRIPTIONS
  // ==========================
  useEffect(() => {
    const unsubscribe = firebaseService.subscribeToComplaints((allC) => {
      const sorted = [...allC].sort((a, b) => {
        if (a.priority === "high" && b.priority !== "high") return -1;
        if (a.priority !== "high" && b.priority === "high") return 1;
        return b.createdAt - a.createdAt;
      });

      setComplaints(sorted);
      setStats({
        total: allC.length,
        pending: allC.filter((c) => c.status !== "done").length,
        completed: allC.filter((c) => c.status === "done").length,
      });
    });

    const fetchSweepers = async () => {
      const allS = await firebaseService.getAllSweepers();
      setSweepers(allS);
    };

    fetchSweepers();
    return () => unsubscribe();
  }, []);

  // ==========================
  // MAP INITIALIZATION
  // ==========================
  useEffect(() => {
    if (viewMode === "map" && mapRef.current && typeof google !== "undefined") {
      if (!googleMap.current) {
        googleMap.current = new google.maps.Map(mapRef.current, {
          center: { lat: 20.5937, lng: 78.9629 },
          zoom: 5,
        });
      }

      markers.current.forEach((m) => m.setMap(null));
      markers.current = [];

      const bounds = new google.maps.LatLngBounds();

      complaints.forEach((c) => {
        const color =
          c.status === "done"
            ? "#34A853"
            : c.priority === "high"
            ? "#EA4335"
            : "#1A73E8";

        const marker = new google.maps.Marker({
          position: { lat: c.latitude, lng: c.longitude },
          map: googleMap.current,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 2,
            scale: 10,
          },
        });

        marker.addListener("click", () => setSelectedComplaint(c));
        markers.current.push(marker);
        bounds.extend(marker.getPosition());
      });

      if (complaints.length) googleMap.current.fitBounds(bounds);
    }
  }, [viewMode, complaints]);

  // ==========================
  // ACTIONS
  // ==========================
  const assignTask = async (complaintId: string, sweeperId: string) => {
    const sweeper = sweepers.find((s) => s.uid === sweeperId);
    if (!sweeper) return;

    await firebaseService.updateComplaint(complaintId, {
      status: "review",
      assignedSweeperId: sweeperId,
      assignedSweeperName: sweeper.name,
    });
  };

  const approveResolution = async (complaintId: string) => {
    await firebaseService.updateComplaint(complaintId, { status: "done" });
    setSelectedComplaint(null);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingEvent(true);

    try {
      const pos = await getCurrentPosition();
      await firebaseService.createEvent({
        title: eventTitle,
        date: new Date(eventDate).getTime(),
        description: eventDesc,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        participants: [],
      });

      setEventTitle("");
      setEventDate("");
      setEventDesc("");
      setShowEventForm(false);
      alert("Event created!");
    } catch {
      alert("GPS required to create event.");
    } finally {
      setIsCreatingEvent(false);
    }
  };

  // ==========================
  // UI
  // ==========================
  return (
    <div className="space-y-8 text-black">
      {/* ACTION BAR */}
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <h2 className="text-2xl font-bold">Admin Console</h2>

        <div className="flex gap-3">
          <button
            onClick={() => setViewMode(viewMode === "list" ? "map" : "list")}
            className="px-6 py-3 rounded-xl font-bold border"
          >
            {viewMode === "list" ? "🗺 Map View" : "📋 List View"}
          </button>

          <button
            onClick={() => setShowEventForm(true)}
            className="bg-[#34A853] text-white px-6 py-3 rounded-xl font-bold"
          >
            📅 Host Drive
          </button>

          <button
            onClick={handleLogout}
            className="bg-red-50 text-red-600 px-5 py-3 rounded-xl font-bold border border-red-200"
          >
            Logout
          </button>
        </div>
      </div>

      {/* REST OF YOUR UI (unchanged) */}
      {/* 👆 Everything below works exactly as before */}
    </div>
  );
};
