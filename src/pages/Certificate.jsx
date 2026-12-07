import { useState, useEffect } from "react";
import "./css/Certificate.css";
import Sidebar from "../components/Sidebar";
import TableActions from "../components/TableActions";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";

const API_BASE_URL = import.meta.env.VITE_BASE_URL;

function Certificate() {
  const [certificates, setCertificates] = useState([]);
  const [searchNumber, setSearchNumber] = useState("");
  const [searchDate, setSearchDate] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [activeRenewals, setActiveRenewals] = useState([]);
  const [renewWindowDays, setRenewWindowDays] = useState(() => {
    const stored = localStorage.getItem('renewWindowDays');
    return stored ? parseInt(stored, 10) : 90;
  });
  const [isMobile, setIsMobile] = useState(window.innerWidth < 900);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const certificateCategories = [
    "Food Safety Certification",
    "Quality Management System",
    "Environmental Management",
    "Occupational Health & Safety",
    "Halal Certification",
    "Organic Certification"
  ];

  const standards = [
    "ISO 22000:2018",
    "ISO 9001:2015",
    "ISO 14001:2015",
    "ISO 45001:2018",
    "HACCP",
    "GLOBALG.A.P.",
    "BRCGS",
    "FSSC 22000"
  ];

  // const { user } = useAuth();

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 900);
    };

    window.addEventListener("resize", handleResize);
    fetchCertificates();
    fetchActiveRenewals();
    fetchRenewWindow();

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const fetchRenewWindow = async () => {
    try {
      const token = JSON.parse(localStorage.getItem("accessToken"));
      const response = await axios.get(`${API_BASE_URL}/settings/renewWindowDays`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (response.data && response.data.status === 'success') {
        const val = response.data.data.value;
        setRenewWindowDays(val || 90);
        localStorage.setItem('renewWindowDays', (val || 90).toString());
      }
    } catch (err) {
      console.error("Failed to fetch renew window setting:", err);
      // Fallback to localStorage if error
      const stored = localStorage.getItem('renewWindowDays');
      if (stored) {
        setRenewWindowDays(parseInt(stored, 10));
      }
    }
  };

  const fetchActiveRenewals = async () => {
    try {
      const token = JSON.parse(localStorage.getItem("accessToken"));
      const response = await axios.get(`${API_BASE_URL}/applications`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.data && Array.isArray(response.data)) {
        const renewals = response.data.filter(app => 
          app.category === "Renewal Application" && 
          !["issued", "rejected", "expired", "active", "expiring soon", "certified", "cancelled", "inactive"].includes(app.status?.toLowerCase().trim())
        );
        setActiveRenewals(renewals);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const isCertificateRenewalActive = (cert) => {
    if (!cert || !activeRenewals || activeRenewals.length === 0) return false;
    const certId = (cert._id?.toString() || cert._id);
    const certAppId = (cert.applicationId?._id || cert.applicationId)?.toString();
    const certBranchId = (cert.branchId?._id || cert.branchId)?.toString();

    return activeRenewals.some(app => {
      const appRenewedCertId = (app.renewedCertificateId?._id || app.renewedCertificateId)?.toString();
      const appRenewedAppId = (app.renewedApplicationId?._id || app.renewedApplicationId)?.toString();
      const appBranchId = (app.branchId?._id || app.branchId)?.toString();

      // 1. Direct match with renewed certificate
      if (appRenewedCertId && appRenewedCertId === certId) return true;

      // 2. Direct match with renewed application
      if (appRenewedAppId && certAppId && appRenewedAppId === certAppId) return true;

      // 3. Fallback for legacy renewals without renewedCertificateId: match branch only if no specific cert was designated
      if (!appRenewedCertId && !appRenewedAppId && appBranchId === certBranchId) {
        return true;
      }
      return false;
    });
  };

  const fetchCertificates = async () => {
    try {
      setLoading(true);
      setError("");
      
      // If user is authenticated, fetch their certificates

        const token = JSON.parse(localStorage.getItem("accessToken"));
        const response = await axios.get(
          `${API_BASE_URL}/certificates`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );
        if (response.data && Array.isArray(response.data)) {
          const sortedCerts = response.data.sort((a, b) => new Date(b.issueDate) - new Date(a.issueDate));
          setCertificates(sortedCerts);
        } else {
          setCertificates([]);
        }
    } catch (err) {
      console.error("Error fetching certificates:", err);
      const errorMessage = err.response?.data?.message || err.message || "Failed to load certificates";
      setError(errorMessage);
      setCertificates([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredCertificates = certificates.filter(cert => {
    const matchesNumber = cert.certificateNumber?.toLowerCase().includes(searchNumber.toLowerCase());
    const matchesDate = searchDate ? cert.issueDate?.includes(searchDate) : true;
    let matchesStatus = true;
    if (searchStatus) {
      const searchLower = searchStatus.toLowerCase();
      const certStatusLower = (cert.status || '').toLowerCase();
      const isUnderRenewal = cert.status === 'Renewal' || cert.status === 'pending_renewal' || isCertificateRenewalActive(cert);

      if (searchLower === 'renewal') {
        matchesStatus = isUnderRenewal;
      } else if (searchLower === 'expired' || searchLower === 'expiring soon') {
        matchesStatus = !isUnderRenewal && certStatusLower === searchLower;
      } else {
        matchesStatus = certStatusLower === searchLower;
      }
    }
    
    return matchesNumber && matchesDate && matchesStatus;
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchNumber, searchDate, searchStatus]);

  const totalPages = Math.ceil(filteredCertificates.length / itemsPerPage) || 1;
  const paginatedCertificates = filteredCertificates.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleViewCertificate = (certificate) => {
    setSelectedCertificate(certificate);
    setShowCertificateModal(true);
  };

  const handleDownloadCertificate = async (certificate, specificPath = null) => {
    try {
      setDownloading(true);
      setError("");
      setSuccess("");

      const token = JSON.parse(localStorage.getItem("accessToken"));
      const certId = certificate._id || certificate.id;

      // Determine the target path (prefer specificPath, then pdfPaths array, then pdfPath string)
      const targetPath = specificPath 
        || (certificate.pdfPaths && certificate.pdfPaths.length > 0 ? certificate.pdfPaths[0] : null)
        || certificate.pdfPath;

      if (targetPath) {
        // Normalize downloadUrl (ensure we hit /api/files/:id without double /api or missing /api)
        let downloadUrl = targetPath;
        if (!targetPath.startsWith('http')) {
          let cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
          if (cleanPath.startsWith('/api/files/')) {
            cleanPath = cleanPath.slice(4);
          }
          const base = API_BASE_URL.endsWith('/api') ? API_BASE_URL : `${API_BASE_URL}/api`;
          downloadUrl = `${base}${cleanPath}`;
        }

        // Open in new tab so the user can view it immediately
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');

        const response = await fetch(downloadUrl, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!response.ok) throw new Error("Failed to fetch file");
        const blob = await response.blob();
        const mimeExt = blob.type.split('/')[1] || 'pdf';
        const ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `Certificate_${certificate.certificateNumber || 'certificate'}.${ext}`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        setSuccess("Certificate opened and downloaded successfully!");
        setTimeout(() => setSuccess(""), 3000);
        return;
      }

      // Use the backend download endpoint as fallback
      const downloadUrl = `${API_BASE_URL}/certificates/${certId}/download`;
      // Open in new tab as fallback for GridFS-stored certificates
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');

      const response = await fetch(downloadUrl, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || "Failed to fetch certificate");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Certificate_${certificate.certificateNumber || 'certificate'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setSuccess("Certificate downloaded successfully!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Error downloading certificate:", err);
      setError(err.message || "Failed to download certificate. The file may not be available yet.");
      setTimeout(() => setError(""), 3000);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadLabel = async (certificate, specificPath = null) => {
    try {
      setDownloading(true);
      setError("");
      setSuccess("");

      const targetPath = specificPath 
        || (certificate.labelPaths && certificate.labelPaths.length > 0 ? certificate.labelPaths[0] : null)
        || certificate.labelPath;

      if (!targetPath) {
         throw new Error("No label path available");
      }

      const token = JSON.parse(localStorage.getItem("accessToken"));
      
      // Normalize downloadUrl (ensure we hit /api/files/:id without double /api or missing /api)
      let downloadUrl = targetPath;
      if (!targetPath.startsWith('http')) {
        let cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
        if (cleanPath.startsWith('/api/files/')) {
          cleanPath = cleanPath.slice(4);
        }
        const base = API_BASE_URL.endsWith('/api') ? API_BASE_URL : `${API_BASE_URL}/api`;
        downloadUrl = `${base}${cleanPath}`;
      }

      window.open(downloadUrl, '_blank', 'noopener,noreferrer');

      const response = await fetch(downloadUrl, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) throw new Error("Failed to fetch file");
      
      const blob = await response.blob(); 
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      
      // Determine extension from MIME type
      const mimeExt = blob.type.split('/')[1] || 'png';
      const ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
      
      link.setAttribute('download', `Label_${certificate.certificateNumber || 'certificate'}.${ext}`);
      
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      
      setSuccess("Label opened and downloaded successfully!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      console.error("Error downloading label:", err);
      setError("Failed to download label. The file may not be available yet.");
      setTimeout(() => setError(""), 3000);
    } finally {
      setDownloading(false);
    }
  };

  const handleRenewCertificate = (certificate) => {
    // Navigate to applications page with action for renewal
    window.location.href = `/applications?action=renew&certId=${certificate._id}`;
  };

  const getStatusColor = (status) => {
    const colors = {
      "Active": "#16a34a", /* Green */
      "Expiring Soon": "#ea580c", /* Orange */
      "Expired": "#dc2626", /* Red */
      "Suspended": "#6b7280",
      "Revoked": "#dc2626",
      "Pending": "#6366f1",
      "Renewal": "#d97706", /* Amber */
      "Under Renewal": "#d97706",
      "pending_renewal": "#d97706",
      "Inactive": "#6b7280"
    };
    return colors[status] || "#6b7280";
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    
    try {
      const date = new Date(dateString);
      return isNaN(date.getTime()) 
        ? "Invalid Date" 
        : date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          });
    } catch (err) {
      console.error("Error formatting date:", err);
      return "Invalid Date";
    }
  };

  const calculateDaysRemaining = (expiryDate) => {
    if (!expiryDate) return null;
    
    try {
      const today = new Date();
      const expiry = new Date(expiryDate);
      const diffTime = expiry - today;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays;
    } catch (err) {
      console.error("Error calculating days remaining:", err);
      return null;
    }
  };

  const handleClearFilters = () => {
    setSearchNumber("");
    setSearchDate("");
    setSearchStatus("");
  };

  return (
    <div className="dash">
      <Sidebar activeCert='active' />
      <main className="content cert">
        <div className="manage-applications">
          <div className="header">
            <h2>Manage Certificates</h2>
            <div className="header-actions">
              <button 
                className="renew-btn" 
                onClick={() => alert('Export feature coming soon')}
                disabled={loading}
              >
                <i className="fas fa-file-export"></i> Export
              </button>
              {/* <button 
                className="new-btn" 
                onClick={() => alert('Generate certificate feature coming soon')}
                disabled={loading}
              >
                <i className="fas fa-file-certificate"></i> Generate
              </button> */}
            </div>
          </div>

          {success && (
            <div className="alert success">
              <i className="fas fa-check-circle"></i> {success}
            </div>
          )}

          {error && (
            <div className="alert error">
              <i className="fas fa-exclamation-circle"></i> {error}
            </div>
          )}

          {/* Search & Filters */}
          <div className="search-box">
            <div className="field">
              <label>Certificate Number</label>
              <input
                type="text"
                placeholder="Search..."
                value={searchNumber}
                onChange={(e) => setSearchNumber(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className="field">
              <label>Issue Date</label>
              <input
                type="date"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className="field">
              <label>Status</label>
              <select 
                value={searchStatus} 
                onChange={(e) => setSearchStatus(e.target.value)}
                disabled={loading}
                style={{ padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #d1d5db', width: '100%', outline: 'none' }}
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="expiring soon">Expiring Soon</option>
                <option value="expired">Expired</option>
                <option value="renewal">Under Renewal</option>
              </select>
            </div>
            <button 
              className="search-btn"
              onClick={handleClearFilters}
              disabled={loading}
            >
              <i className="fas fa-times"></i> Clear
            </button>
          </div>

          {/* Certificates Table */}
          <div className="table-wrapper">
            <div className="table-header">
              <h3>Certificates ({filteredCertificates.length})</h3>
              <div className="table-actions">
                <button 
                  className="action-btn" 
                  onClick={fetchCertificates}
                  disabled={loading}
                >
                  <i className={`fas fa-sync-alt ${loading ? 'fa-spin' : ''}`}></i>
                </button>
              </div>
            </div>
            
            {loading ? (
              <div className="loading">
                <i className="fas fa-spinner fa-spin"></i> Loading certificates...
              </div>
            ) : certificates.length === 0 ? (
              <div className="no-data-message">
                <i className="fas fa-file-certificate" style={{ fontSize: '48px', color: '#6b7280', marginBottom: '16px' }}></i>
                <h3>No Certificates Found</h3>
                <p>You don't have any certificates yet. Submit an application to get certified.</p>
              </div>
            ) : (
              <table className="applications-table">
                <thead>
                  <tr>
                    <th>Certificate Number</th>
                    <th>Manufacturing Facility</th>
                    <th>Type</th>
                    <th>Standard</th>
                    <th>Status</th>
                    {/* <th>Product</th> */}
                    <th>Expiry Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody style={{overflowY: "auto"}}>
                  {paginatedCertificates.map((cert) => {
                    const isUnderRenewal = cert.status === 'Renewal' || cert.status === 'pending_renewal' || isCertificateRenewalActive(cert);
                    const daysRemaining = calculateDaysRemaining(cert.expiryDate);
                    const isExpiringSoon = !isUnderRenewal && daysRemaining !== null && daysRemaining <= renewWindowDays && daysRemaining > 0;
                    const isExpired = !isUnderRenewal && (cert.status === 'Expired' || cert.status === 'expired' || (daysRemaining !== null && daysRemaining <= 0));
                    const badgeColor = getStatusColor(isUnderRenewal ? 'Renewal' : cert.status);
                    
                    return (
                      <tr key={cert._id}>
                        <td>
                          <span className="app-number">{cert.certificateNumber || "N/A"}</span>
                        </td>
                        <td>{cert.branchId?.branchName || "N/A"}</td>
                        <td>{cert.certificateType || "N/A"}</td>
                        <td>
                          <span 
                            className="status-badge"
                            style={{ 
                              backgroundColor: '#e0f2fe',
                              color: '#0369a1',
                              border: '1px solid #bae6fd',
                              fontSize: "12px",
                              textWrap: "nowrap"
                            }}
                          >
                            {cert.standard || "N/A"}
                          </span>
                        </td>
                        <td>
                          <span 
                            className="status-badge"
                            style={{ 
                              backgroundColor: badgeColor + '20',
                              color: badgeColor,
                              border: `1px solid ${badgeColor}`,
                              fontSize: "12px",
                              textWrap: "nowrap"
                            }}
                          >
                            {isUnderRenewal ? (
                              <><i className="fas fa-sync-alt fa-spin" style={{ fontSize: '10px', marginRight: '4px' }}></i> Renewal in Progress</>
                            ) : (
                              <>
                                {cert.status || "Unknown"}
                                {isExpiringSoon && ` (${daysRemaining}d)`}
                              </>
                            )}
                          </span>
                        </td>
                        {/* <td>{cert?.product?.name || "N/A"}</td> */}
                        <td>{formatDate(cert.expiryDate)}</td>
                        <td>
                          <TableActions 
                            actions={[
                              {
                                label: 'View Details',
                                icon: <i className="fas fa-eye"></i>,
                                onClick: () => handleViewCertificate(cert)
                              },
                              {
                                label: 'Download',
                                icon: <i className="fas fa-download"></i>,
                                onClick: () => handleDownloadCertificate(cert),
                                disabled: downloading
                              },
                              cert.labelPath && {
                                label: 'Download Label',
                                icon: <i className="fas fa-tag"></i>,
                                onClick: () => handleDownloadLabel(cert),
                                disabled: downloading
                              },
                              !isUnderRenewal &&
                              (cert.status === 'Active' || cert.status === 'Expiring Soon' || cert.status === 'Expired' || cert.status === 'expired') && 
                              cert.status !== 'Inactive' &&
                              (isExpiringSoon || isExpired) && {
                                label: 'Renew',
                                icon: <i className="fas fa-sync-alt"></i>,
                                onClick: () => handleRenewCertificate(cert)
                              }
                            ].filter(Boolean)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {filteredCertificates.length === 0 && certificates.length > 0 && (
                    <tr>
                      <td colSpan="7" className="no-data">
                        No matching certificates found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
            
            {totalPages > 1 && (
              <div className="pagination" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px', gap: '15px', borderTop: '1px solid #e5e7eb' }}>
                <button 
                  onClick={() => setCurrentPage(p => p - 1)} 
                  disabled={currentPage === 1}
                  style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #d1d5db', background: currentPage === 1 ? '#f9fafb' : 'white', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', color: '#374151' }}
                >
                  Prev
                </button>
                <span style={{ fontSize: '14px', color: '#4b5563' }}>Page {currentPage} of {totalPages}</span>
                <button 
                  onClick={() => setCurrentPage(p => p + 1)} 
                  disabled={currentPage === totalPages}
                  style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #d1d5db', background: currentPage === totalPages ? '#f9fafb' : 'white', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', color: '#374151' }}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Certificate Detail Modal */}
        {showCertificateModal && selectedCertificate && (
          <div className="modal modal-large">
            <div className="modal-content">
              <div className="modal-header">
                <h3>
                  <i className="fas fa-file-certificate"></i> Certificate Details
                </h3>
                <button 
                  className="close-btn" 
                  onClick={() => setShowCertificateModal(false)}
                  disabled={downloading}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>
              
              <div style={{ padding: '24px' }}>
                <div className="info-grid" style={{ marginBottom: '24px' }}>
                  <div className="info-item">
                    <span className="info-label">Certificate Number:</span>
                    <span className="info-value">{selectedCertificate.certificateNumber || "N/A"}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Manufacturing Facility:</span>
                    <span className="info-value">{selectedCertificate.branchId?.branchName || "N/A"}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Certificate Type:</span>
                    <span className="info-value">{selectedCertificate.certificateType || "N/A"}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Standard:</span>
                    <span className="info-value">{selectedCertificate.standard || "N/A"}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Status:</span>
                    <span className="info-value">
                      {(() => {
                        const isModalCertUnderRenewal = selectedCertificate.status === 'Renewal' || selectedCertificate.status === 'pending_renewal' || isCertificateRenewalActive(selectedCertificate);
                        const modalBadgeColor = getStatusColor(isModalCertUnderRenewal ? 'Renewal' : selectedCertificate.status);
                        return (
                          <span 
                            className="status-badge"
                            style={{ 
                              backgroundColor: modalBadgeColor + '20',
                              color: modalBadgeColor
                            }}
                          >
                            {isModalCertUnderRenewal ? 'Renewal in Progress' : (selectedCertificate.status || "Unknown")}
                          </span>
                        );
                      })()}
                    </span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Product:</span>
                    <span className="info-value">{selectedCertificate.product?.name || "N/A"}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Issue Date:</span>
                    <span className="info-value">{formatDate(selectedCertificate.issueDate)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Expiry Date:</span>
                    <span className="info-value">{formatDate(selectedCertificate.expiryDate)}</span>
                  </div>
                </div>

                {/* Expiry Warning */}
                {selectedCertificate.status === 'Expiring Soon' && (
                  <div className="renewal-notice" style={{ marginBottom: '24px' }}>
                    <i className="fas fa-exclamation-triangle"></i>
                    <p>
                      <strong>Important:</strong> This certificate expires in {calculateDaysRemaining(selectedCertificate.expiryDate)} days. 
                      Please initiate renewal process to avoid certification lapse.
                    </p>
                  </div>
                )}

                {/* Certificate Documents - Support for both old pdfPath and new pdfPaths array */}
                <div className="additional-docs" style={{ marginTop: '20px', padding: '16px', background: '#f3f4f6', borderRadius: '8px', marginBottom: '24px' }}>
                  {(selectedCertificate.pdfPaths && selectedCertificate.pdfPaths.length > 0) ? (
                    selectedCertificate.pdfPaths.map((path, index) => (
                      <div key={index} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: index !== selectedCertificate.pdfPaths.length - 1 ? '16px' : 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{ background: '#e5e7eb', padding: '8px', borderRadius: '6px' }}>
                            <i className="fas fa-file-pdf" style={{ color: '#ef4444' }}></i>
                          </div>
                          <div>
                            <h4 style={{ margin: 0, fontSize: '14px', color: '#111827' }}>Certificate Document {selectedCertificate.pdfPaths.length > 1 ? index + 1 : ''}</h4>
                            <p style={{ margin: 0, fontSize: '12px', color: '#6b7280' }}>Official certification file</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleDownloadCertificate(selectedCertificate, path)}
                          disabled={downloading}
                          style={{ padding: '8px 16px', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                          <i className="fas fa-download"></i>
                          Download
                        </button>
                      </div>
                    ))
                  ) : (
                    /* Fallback for single pdfPath string */
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ background: '#e5e7eb', padding: '8px', borderRadius: '6px' }}>
                          <i className="fas fa-file-pdf" style={{ color: '#ef4444' }}></i>
                        </div>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '14px', color: '#111827' }}>Certificate Document</h4>
                          <p style={{ margin: 0, fontSize: '12px', color: '#6b7280' }}>Official certification file</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleDownloadCertificate(selectedCertificate)}
                        disabled={downloading}
                        style={{ padding: '8px 16px', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                      >
                        <i className="fas fa-download"></i>
                        Download
                      </button>
                    </div>
                  )}
                </div>

                {/* Additional Documents - Support for both old labelPath and new labelPaths array */}
                {((selectedCertificate.labelPaths && selectedCertificate.labelPaths.length > 0) || selectedCertificate.labelPath) && (
                  <div className="additional-docs" style={{ marginTop: '20px', padding: '16px', background: '#f3f4f6', borderRadius: '8px', marginBottom: '24px' }}>
                    {/* Map over labelPaths if it exists and is not empty */}
                    {selectedCertificate.labelPaths && selectedCertificate.labelPaths.length > 0 ? (
                      selectedCertificate.labelPaths.map((path, index) => (
                        <div key={index} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: index !== selectedCertificate.labelPaths.length - 1 ? '16px' : 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ background: '#e5e7eb', padding: '8px', borderRadius: '6px' }}>
                              <i className="fas fa-tag" style={{ color: '#4b5563' }}></i>
                            </div>
                            <div>
                              <h4 style={{ margin: 0, fontSize: '14px', color: '#111827' }}>Product Label {selectedCertificate.labelPaths.length > 1 ? index + 1 : ''}</h4>
                              <p style={{ margin: 0, fontSize: '12px', color: '#6b7280' }}>Approved labeling guidelines</p>
                            </div>
                          </div>
                          <button 
                            onClick={() => handleDownloadLabel(selectedCertificate, path)}
                            disabled={downloading}
                            style={{ padding: '8px 16px', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                          >
                            <i className="fas fa-download"></i>
                            Download
                          </button>
                        </div>
                      ))
                    ) : (
                      /* Fallback for single labelPath string */
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{ background: '#e5e7eb', padding: '8px', borderRadius: '6px' }}>
                            <i className="fas fa-tag" style={{ color: '#4b5563' }}></i>
                          </div>
                          <div>
                            <h4 style={{ margin: 0, fontSize: '14px', color: '#111827' }}>Product Label</h4>
                            <p style={{ margin: 0, fontSize: '12px', color: '#6b7280' }}>Approved labeling guidelines</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleDownloadLabel(selectedCertificate)}
                          disabled={downloading}
                          style={{ padding: '8px 16px', background: 'var(--primary-color)', color: 'white', border: 'none', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
                        >
                          <i className="fas fa-download"></i>
                          Download
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="form-actions">
                  <button 
                    type="button" 
                    className="btn btn-cancel" 
                    onClick={() => setShowCertificateModal(false)}
                    disabled={downloading}
                  >
                    Close
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-submit"
                    onClick={() => handleDownloadCertificate(selectedCertificate)}
                    disabled={downloading}
                  >
                    {downloading ? (
                      <>
                        <i className="fas fa-spinner fa-spin"></i> Downloading...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-download"></i> Download Certificate
                      </>
                    )}
                  </button>
                  {!isCertificateRenewalActive(selectedCertificate) &&
                    selectedCertificate.status !== 'Renewal' &&
                    selectedCertificate.status !== 'pending_renewal' &&
                    selectedCertificate.status !== 'Inactive' &&
                    (selectedCertificate.status === 'Active' || selectedCertificate.status === 'Expiring Soon' || selectedCertificate.status === 'Expired' || selectedCertificate.status === 'expired') && (
                    <button 
                      type="button" 
                      className="btn renew-btn"
                      onClick={() => handleRenewCertificate(selectedCertificate)}
                      disabled={downloading}
                    >
                      <i className="fas fa-sync-alt"></i> Renew Certificate
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default Certificate;