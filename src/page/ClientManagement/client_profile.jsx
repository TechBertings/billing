import React, { useState, useEffect } from "react";
import { FaPaperPlane, FaTimes, FaChevronRight, FaChevronLeft, FaCheck } from "react-icons/fa";
import { supabase } from "../../lib/supabaseClient";
import Step1CoverageStatus   from "../../client_steps/step_1_coverage_status";
import Step2BusinessInfo     from "../../client_steps/step_2_business_info";
import Step3TaxRegistration  from "../../client_steps/step_3_tax_registration";
import Step4AddressLocation  from "../../client_steps/step_4_address_location";
import Step5OwnerDetails     from "../../client_steps/step_5_owner_details";
import Step6ContactInfo      from "../../client_steps/step_6_contact_info";
import ClientBulkImport      from "../../components/client_bulk_import"; // ← NEW


// ─── INITIAL STATE ────────────────────────────────────────────────────────────
const initialForm = {
  client_id_number: "",
  account: "",
  date_of_coverage: "",
  month_of_coverage: "",
  status: "",
  business_registration: "",
  line_of_business: "",
  // Sole Proprietor name fields
  first_name: "",
  middle_name: "",
  last_name: "",
  // Non-sole-prop
  business_name: "",
  trade_name: "",
  tax_type: "",
  source_of_income: "",
  tax_payer_classification: "",
  business_registration_numbers: "",
  tin: "",
  sec_registration_no: "",
  date_of_incorporation: "",
  dti_registration: "",
  date_of_expiration: "",
  sss_employer_no: "",
  phic_employer_no: "",
  hdmf_employer_no: "",
  corporation_signatory_type: "",
  sole_proprietor_signatory_type: "",
  registered_business_address: "",
  rdo: "",
  district: "",
  zip_code: "",
  google_map_location: "",
  entity_type: "",
  fathers_name: "",
  mothers_maiden_name: "",
  marital_status: "",
  date_of_birth: "",
  citizenship: "",
  gender: "",
  present_home_address: "",
  permanent_home_address: "",
  personal_email_address: "",
  contact_person: "",
  designation: "",
  email_address: "",
    pdf_password: "",
  contact_number: "",
  official_office_contact_number: "",
  annual_meeting_date: "",
  president_name: "",
  corporate_secretary_name: "",
  tagged_user_ids: [],
};

const STEPS = [
  { id: 1, label: "Coverage & Status" },
  { id: 2, label: "Business Info" },
  { id: 3, label: "Tax & Registration" },
  { id: 4, label: "Address & Location" },
  { id: 5, label: "Owner Details" },
  { id: 6, label: "Contact Info" },
];

const generateNextID = async () => {
  const year = String(new Date().getFullYear());

  const { data } = await supabase
    .from("client_profile")
    .select("client_id")
    .ilike("client_id", `${year}-%`)
    .order("client_id", { ascending: false })
    .limit(1);

  let counter = 1;
  if (data && data.length > 0) {
    const last = parseInt(data[0].client_id?.split("-")[1]) || 0;
    counter = last + 1;
  }
  return `${year}-${String(counter).padStart(5, "0")}`;
};

const formatTIN = (val) => {
  let f = val.replace(/[^0-9]/g, "").slice(0, 12);
  if (f.length > 9) f = `${f.slice(0,3)}-${f.slice(3,6)}-${f.slice(6,9)}-${f.slice(9)}`;
  else if (f.length > 6) f = `${f.slice(0,3)}-${f.slice(3,6)}-${f.slice(6)}`;
  else if (f.length > 3) f = `${f.slice(0,3)}-${f.slice(3)}`;
  return f;
};

// ─── STEP BAR ─────────────────────────────────────────────────────────────────
const StepBar = ({ current, onStepClick }) => (
  <div className="mb-6">
    <div className="flex items-center w-full">
      {STEPS.map((step, idx) => {
        const done   = current > step.id;
        const active = current === step.id;
        return (
          <React.Fragment key={step.id}>
            <button
              type="button"
              onClick={() => onStepClick(step.id)}
              title={step.label}
              className="flex flex-col items-center gap-2 shrink-0 group"
            >
              <div
                className={`flex items-center justify-center w-9 h-9 rounded-full text-xs font-semibold border transition-colors
                  ${active
                    ? "bg-teal-700 border-teal-700 text-white ring-4 ring-teal-100"
                    : done
                    ? "bg-teal-700 border-teal-700 text-white"
                    : "bg-white border-slate-300 text-slate-400 group-hover:border-slate-400 group-hover:text-slate-600"}`}
              >
                {done ? <FaCheck size={10} /> : step.id}
              </div>
              <span
                className={`hidden md:block text-[11px] leading-tight text-center w-24 h-7 transition-colors
                  ${active ? "text-teal-800 font-semibold" : "text-slate-400 font-medium"}`}
              >
                {step.label}
              </span>
            </button>
            {/* single connector (the duplicate was removed) */}
            {idx < STEPS.length - 1 && (
              <div className={`flex-1 h-px mx-1 md:mx-2 mb-7 transition-colors ${done ? "bg-teal-700" : "bg-slate-200"}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  </div>
);

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function ClientProfile() {
  const [mode, setMode]           = useState("single"); // ← NEW: "single" | "bulk"
  const [formData, setFormData]   = useState({ ...initialForm, client_id_number: "Generating..." });
  const [step, setStep]           = useState(1);
  const [loading, setLoading]     = useState(false);
  const [message, setMessage]     = useState("");
  const [messageType, setMessageType] = useState("");
  const [mapInput, setMapInput]   = useState("");
  const [mapQuery, setMapQuery]   = useState("Philippines");
  const [ddLoading, setDdLoading] = useState(true);
 const [dropdowns, setDropdowns] = useState({
  status: [], business_registration: [], line_of_business: [],
  tax_type: [], source_of_income: [], tax_payer_classification: [],
    vat_type: [], account: [], users: [],
});

   // Fetch dropdowns
  useEffect(() => {
    const fetchDropdowns = async () => {
      setDdLoading(true);
      try {
        const [stat, br, lob, tt, soi, tpc, vt, acct, usr] = await Promise.all([
          supabase.from("status").select("id, status").order("id"),
          supabase.from("business_registration").select("id, business_registration").order("id"),
          supabase.from("line_of_business").select("id, line_of_business").order("id"),
          supabase.from("tax_type").select("id, tax_type").order("id"),
          supabase.from("source_of_income").select("id, source_of_income").order("id"),
          supabase.from("tax_payer_classification").select("id, tax_payer_classification").order("id"),
          supabase.from("vat_type").select("id, vat_type").order("id"),
          supabase.from("account").select("id, account").order("account"),
          supabase.from("users").select("id, username, full_name").order("full_name"),
        ]);

        if (usr.error) console.error("Users fetch error:", usr.error.message);

        setDropdowns({
          status: stat.data || [],
          business_registration: br.data || [],
          line_of_business: lob.data || [],
          tax_type: tt.data || [],
          source_of_income: soi.data || [],
          tax_payer_classification: tpc.data || [],
          vat_type: vt.data || [],
          account: acct.data || [],
          users: usr.data || [],
        });
      } catch (err) {
        console.error(err);
      } finally {
        setDdLoading(false);
      }
    };
    fetchDropdowns();
  }, []);

  // Auto-set status after dropdowns load
  useEffect(() => {
    if (!ddLoading && dropdowns.status.length > 0) {
      setFormData((p) => ({ ...p, status: p.status || "Active" }));
    }
  }, [ddLoading]);

  // Generate client ID on mount
  useEffect(() => {
    generateNextID().then((id) =>
      setFormData((p) => ({ ...p, client_id_number: id }))
    );
  }, []);

  // ─── HANDLE CHANGE ──────────────────────────────────────────────────────────
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    if (type === "checkbox") {
      setFormData((p) => ({ ...p, [name]: checked ? "Yes" : "No" }));

    } else if (name === "tin") {
      setFormData((p) => ({ ...p, tin: formatTIN(value) }));

    } else if (name === "business_registration") {
      const entityType =
        value === "Sole Proprietor" ? "Sole Proprietor"
        : value ? "Corporation"
        : "";
      setFormData((p) => ({
        ...p,
        business_registration: value,
        entity_type: entityType,
        business_name: "",
        first_name: "",
        middle_name: "",
        last_name: "",
      }));

    } else {
      setFormData((p) => ({ ...p, [name]: value }));
    }
  };

  // ─── RESET ──────────────────────────────────────────────────────────────────
  const handleReset = () => {
    setFormData({ ...initialForm, client_id_number: "Generating..." });
    setMapInput(""); setMapQuery("Philippines"); setStep(1); setMessage("");
    generateNextID().then((id) =>
      setFormData((p) => ({ ...p, client_id_number: id, status: "Active" }))
    );
  };

 const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const BUSINESS_REG_STEP = 2; // step kung nasaan ang Business Registration field
const PERMIT_STEP = 3;       // step kung nasaan ang date_of_expiration  ← NEW

// ← NEW: returns error string, o null kung OK
const validatePermitDates = () => {
  const exp = formData.date_of_expiration;
  if (!exp) return null; // optional field

  const expDate = new Date(exp + "T00:00:00");
  if (isNaN(expDate.getTime())) return "Date of Expiration is not a valid date.";

  if (formData.date_of_incorporation) {
    const inc = new Date(formData.date_of_incorporation + "T00:00:00");
    if (expDate <= inc) return "Date of Expiration must be later than the Date of Incorporation.";
  }
  if (expDate.getFullYear() > new Date().getFullYear() + 20) {
    return "Date of Expiration looks too far ahead. Please double-check the year.";
  }
  return null;
};

// ← NEW: hindi nagba-block, kinukumpirma lang kapag expired na
const confirmIfExpired = () => {
  const exp = formData.date_of_expiration;
  if (!exp) return true;
  const today = new Date(new Date().toDateString());
  if (new Date(exp + "T00:00:00") < today) {
    return window.confirm("This permit is already expired. Do you still want to continue?");
  }
  return true;
};  

const goToStep = (target) => {
  if (target > BUSINESS_REG_STEP && !formData.business_registration) {
    setMessage("❌ Business Registration is required. Please select one before proceeding.");
    setMessageType("error");
    setStep(BUSINESS_REG_STEP);
    return;
  }

  // ← NEW: validate permit dates kapag aalis sa Step 3 papunta sa mas mataas na step
  if (step === PERMIT_STEP && target > PERMIT_STEP) {
    const permitErr = validatePermitDates();
    if (permitErr) {
      setMessage(`❌ ${permitErr}`);
      setMessageType("error");
      return;
    }
    if (!confirmIfExpired()) return;
  }

  setMessage("");
  setStep(target);
};

  // ─── SUBMIT ─────────────────────────────────────────────────────────────────
 const handleSubmit = async () => {
   if (!formData.business_registration) {
    setMessage("❌ Business Registration is required.");
    setMessageType("error");
    setStep(BUSINESS_REG_STEP);
    return;
  }
  // ← NEW
  const permitErr = validatePermitDates();
  if (permitErr) {
    setMessage(`❌ ${permitErr}`);
    setMessageType("error");
    setStep(PERMIT_STEP);
    return;
  }
  if (!formData.email_address || !formData.email_address.trim()) {
      setMessage("❌ Email Address is required. Please go to Step 6 (Contact Info) and enter a valid email.");
      setMessageType("error");
      setStep(6);
      return;
    }
    if (!isValidEmail(formData.email_address)) {
      setMessage("❌ Please enter a valid email address (e.g. name@example.com).");
      setMessageType("error");
      setStep(6);
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const freshID = await generateNextID();
      const isSoleProp = formData.business_registration === "Sole Proprietor";

      const { error } = await supabase.from("client_profile").insert([{
        client_id: freshID,
        date_of_coverage: formData.date_of_coverage || null,
        month_of_coverage: formData.month_of_coverage || null,
        status: formData.status,
        business_registration: formData.business_registration,
        line_of_business: formData.line_of_business,

        business_name: isSoleProp
          ? `${formData.first_name} ${formData.middle_name} ${formData.last_name}`.replace(/\s+/g, " ").trim()
          : formData.business_name,
        first_name: formData.first_name,
        middle_name: formData.middle_name,
        last_name: formData.last_name,
        trade_name: formData.trade_name,
        tax_type: formData.tax_type,
        source_of_income: formData.source_of_income,
        tax_payer_classification: formData.tax_payer_classification,
        business_registration_numbers: formData.business_registration_numbers,
        tin: formData.tin,
        sec_registration_no: formData.sec_registration_no,
        date_of_incorporation: formData.date_of_incorporation || null,
        dti_registration: formData.dti_registration,
        date_of_expiration: formData.date_of_expiration || null,
        sss_employer_no: formData.sss_employer_no,
        phic_employer_no: formData.phic_employer_no,
        hdmf_employer_no: formData.hdmf_employer_no,
        corporation_signatory_type: formData.corporation_signatory_type,
        sole_proprietor_signatory_type: formData.sole_proprietor_signatory_type,
        registered_business_address: formData.registered_business_address,
        rdo: formData.rdo,
        district: formData.district,
        zip_code: formData.zip_code,
        google_map_location: formData.google_map_location,
        entity_type: formData.entity_type,
        fathers_name: formData.fathers_name,
        mothers_maiden_name: formData.mothers_maiden_name,
        marital_status: formData.marital_status,
        date_of_birth: formData.date_of_birth || null,
        citizenship: formData.citizenship,
        gender: formData.gender,
        present_home_address: formData.present_home_address,
        permanent_home_address: formData.permanent_home_address,
        personal_email_address: formData.personal_email_address,
        contact_person: formData.contact_person,
        designation: formData.designation,
        email_address: formData.email_address,
        pdf_password: formData.pdf_password.trim() || null,
        contact_number: formData.contact_number,
        official_office_contact_number: formData.official_office_contact_number,
        annual_meeting_date: formData.annual_meeting_date || null,
        president_name: formData.president_name,
        corporate_secretary_name: formData.corporate_secretary_name,
        approval_status: "pending",
             account: formData.account || null,
        tagged_user_ids: formData.tagged_user_ids || [],
      }]);

      if (error) throw error;
      setMessage(`✅ Client profile submitted! ID: ${freshID}`);
      setMessageType("success");
      setTimeout(() => handleReset(), 2500);
    } catch (err) {
      setMessage(`❌ Error: ${err.message}`);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  // ─── RENDER STEP ────────────────────────────────────────────────────────────
  const renderStep = () => {
    switch (step) {
      case 1: return <Step1CoverageStatus formData={formData} handleChange={handleChange} setFormData={setFormData} dropdowns={dropdowns} ddLoading={ddLoading} />;      case 2: return <Step2BusinessInfo   formData={formData} handleChange={handleChange} dropdowns={dropdowns} ddLoading={ddLoading} />;
      case 3: return <Step3TaxRegistration formData={formData} handleChange={handleChange} />;
      case 4: return <Step4AddressLocation formData={formData} handleChange={handleChange} setFormData={setFormData} mapInput={mapInput} setMapInput={setMapInput} mapQuery={mapQuery} setMapQuery={setMapQuery} />;
      case 5: return <Step5OwnerDetails   formData={formData} handleChange={handleChange} setFormData={setFormData} />;    
      case 6: return <Step6ContactInfo    formData={formData} handleChange={handleChange} />;
      default: return null;
    }
  };

  const isLastStep  = step === STEPS.length;
  const isFirstStep = step === 1;

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="w-full px-6 py-8 mx-auto max-w-none lg:px-12">
            {/* Header */}
        <div
          className="relative mb-8 overflow-hidden rounded-2xl"
          style={{
            background: "linear-gradient(120deg, #14240a 0%, #2a4a0c 55%, #4d7c0f 130%)",
          }}
        >
          <div className="absolute rounded-full -right-10 -top-16 w-64 h-64 opacity-[0.07] bg-white" />
          <div className="absolute rounded-full right-40 -bottom-24 w-56 h-56 opacity-[0.05] bg-white" />

          <div className="relative flex flex-wrap items-center justify-between gap-4 px-6 py-5">
            <div>
              <p className="text-[11px] font-semibold tracking-widest uppercase text-white/50">
                Client Onboarding
              </p>
              <h1 className="mt-1 text-2xl font-semibold leading-tight text-white">
                Client Profile
              </h1>
              <p className="text-sm text-white/60 mt-0.5">
                {mode === "single"
                  ? "Complete all steps to submit client information for approval"
                  : "Add many clients at once from Excel, or export your client list"}
              </p>
            </div>

            {/* mode toggle */}
            <div className="flex gap-1 p-1 border rounded-lg bg-white/10 border-white/10 backdrop-blur">
              {[["single", "Add one client"], ["bulk", "Import / Export"]].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMode(k)}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition
                    ${mode === k
                      ? "bg-white text-[#14240a] font-semibold"
                      : "text-white/70 hover:bg-white/10 hover:text-white"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {mode === "bulk" ? (
          <ClientBulkImport dropdowns={dropdowns} ddLoading={ddLoading} />
        ) : (
          <>
            <StepBar current={step} onStepClick={goToStep} />

            <div className="bg-white border rounded-lg border-slate-200">
              {/* Step Title Bar */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 md:px-8 bg-slate-50/50">
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Step {step} of {STEPS.length} — {STEPS[step - 1].label}
                  </span>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900">
                    {STEPS[step - 1].label}
                  </h2>
                </div>
                <div className="hidden gap-1 sm:flex">
                  {STEPS.map((s) => (
                    <div key={s.id} className={`h-1 w-6 rounded-full transition-colors
                      ${s.id <= step ? "bg-teal-700" : "bg-slate-200"}`} />
                  ))}
                </div>
              </div>

              <div className="p-6 md:p-8">
                {message && (
                  <div className={`mb-6 p-4 rounded-md border-l-4 text-sm
                    ${messageType === "success" ? "bg-emerald-50 border-emerald-500 text-emerald-700" : "bg-red-50 border-red-500 text-red-700"}`}>
                    {message}
                  </div>
                )}
                {renderStep()}

                {step === 6 && (
                  <div className="max-w-sm mt-6">
                    <label className="block mb-1 text-xs font-medium text-slate-500">
                      SOA PDF Password
                    </label>
                    <input
                      type="text"
                      name="pdf_password"
                      value={formData.pdf_password}
                      onChange={handleChange}
                      placeholder="Blank = TIN ng client"
                      autoComplete="off"
                      className="w-full px-3 py-2 text-sm border rounded-md border-slate-200 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                )}

                {/* Navigation */}
                <div className="flex gap-4 pt-6 mt-10 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                  >
                    <FaTimes size={12} /> Reset
                  </button>
                  <div className="flex gap-3 ml-auto">
                    {!isFirstStep && (
                      <button
                        type="button"
                        onClick={() => setStep((s) => s - 1)}
                        className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium rounded-md border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 transition"
                      >
                        <FaChevronLeft size={11} /> Back
                      </button>
                    )}
                    {!isLastStep ? (
                      <button
                        type="button"
                        onClick={() => goToStep(step + 1)}
                        className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white transition"
                      >
                        Next <FaChevronRight size={11} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading}
                        className="flex items-center gap-2 px-8 py-2.5 text-sm font-medium rounded-md bg-teal-700 text-white transition hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FaPaperPlane size={12} />
                        {loading ? "Submitting..." : "Submit for Approval"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}