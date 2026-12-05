"use client";
import React, { useState } from "react";
import { supabase } from "../../../lib/supabase";
import { uploadToR2 } from "../../../lib/r2Upload";
import {
  FaUserTie,
  FaUser,
  FaPhone,
  FaEnvelope,
  FaMapMarkerAlt,
  FaCalendarAlt,
  FaFileUpload,
  FaCertificate,
  FaCheckCircle,
  FaArrowLeft,
  FaArrowRight,
  FaUsers,
  FaGlobe,
  FaBookOpen,
  FaAward,
  FaBriefcase,
  FaLanguage,
  FaGraduationCap,
  FaPassport,
  FaMoneyBillWave,
} from "react-icons/fa";

const WorkVisaApplicationForm = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMessage, setModalMessage] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);

  const [formData, setFormData] = useState({
    PersonalInformation: {
      firstName: "",
      lastName: "",
      dateOfBirth: "",
      nationality: "",
      passportNumber: "",
    },
    ContactInformation: {
      mobileNumber: "",
      email: "",
      currentAddress: "",
      country: "",
    },
    QualificationsAndExperience: {
      educationType: "",
      bachelorOrMasterDegreeCertificate: null,
      vocationalTrainingCertificates: null,
      cv: null,
      yearsOfProfessionalExperience: "",
      currentJobTitle: "",
    },
    LanguageSkills: {
      germanLanguageLevel: "",
      germanCertificate: null,
      englishLanguageLevel: "",
      englishCertificate: null,
      otherLanguages: [],
    },
    ApplicationDetails: {
      previousStayInGermany: "",
      previousVisaType: "",
      applyingWithSpouse: "",
      CanEarnLivingInGermany: "",
      aboutYouAndYourNeeds: "",
      referenceCode: "",
    },
  });

  // Define form steps
  const steps = [
    {
      id: 0,
      title: "Personal Information",
      description: "Basic personal details",
      icon: FaUser,
      fields: ["PersonalInformation"],
    },
    {
      id: 1,
      title: "Contact Details",
      description: "How we can reach you",
      icon: FaPhone,
      fields: ["ContactInformation"],
    },
    {
      id: 2,
      title: "Qualifications & Experience",
      description: "Education and work background",
      icon: FaBriefcase,
      fields: ["QualificationsAndExperience"],
    },
    {
      id: 3,
      title: "Language Skills",
      description: "Language proficiency levels",
      icon: FaLanguage,
      fields: ["LanguageSkills"],
    },
    {
      id: 4,
      title: "Application Details",
      description: "Additional information and requirements",
      icon: FaFileUpload,
      fields: ["ApplicationDetails"],
    },
  ];

  // Handle input changes
  const handleInputChange = (section, field, value) => {
    setFormData((prevData) => ({
      ...prevData,
      [section]: {
        ...prevData[section],
        [field]: value,
      },
    }));

    // Clear error for this field
    const errorKey = section + "." + field;
    if (errors[errorKey]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[errorKey];
        return newErrors;
      });
    }
  };

  // Handle file upload
  const handleFileChange = (section, field, file) => {
    if (!file) return;

    // Validate file size (10MB) - just return without modal
    if (file.size > 10 * 1024 * 1024) {
      console.warn(
        "File size must be less than 10MB. Please choose a smaller file."
      );
      return;
    }

    // Validate file type - just return without modal
    const allowedTypes = {
      cv: [".pdf", ".doc", ".docx"],
      bachelorOrMasterDegreeCertificate: [".pdf", ".jpg", ".jpeg", ".png"],
      vocationalTrainingCertificates: [".pdf", ".jpg", ".jpeg", ".png"],
      germanCertificate: [".pdf", ".jpg", ".jpeg", ".png"],
      englishCertificate: [".pdf", ".jpg", ".jpeg", ".png"],
    };

    const fileExtension = "." + file.name.split(".").pop().toLowerCase();
    const allowedExtensions = allowedTypes[field] || [
      ".pdf",
      ".jpg",
      ".jpeg",
      ".png",
      ".doc",
      ".docx",
    ];

    if (!allowedExtensions.includes(fileExtension)) {
      console.warn(
        `Invalid file type. Please upload a file with one of these extensions: ${allowedExtensions.join(
          ", "
        )}`
      );
      return;
    }

    setFormData((prevData) => ({
      ...prevData,
      [section]: {
        ...prevData[section],
        [field]: file,
      },
    }));
  };

  // Navigate between steps
  const nextStep = () => {
    // Prevent multiple rapid calls
    if (isNavigating) {
      return;
    }

    // Validate current step before proceeding
    if (!validateCurrentStep()) {
      return; // Don't proceed if validation fails
    }

    if (currentStep < steps.length - 1) {
      setIsNavigating(true);
      setCurrentStep(currentStep + 1);

      // Reset navigation flag after a short delay
      setTimeout(() => {
        setIsNavigating(false);
      }, 100);

      // Scroll to top of the form section smoothly
      setTimeout(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }, 100);
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
      // Scroll to top of the form section smoothly
      setTimeout(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }, 100);
    }
  };

  const goToStep = (stepIndex) => {
    setCurrentStep(stepIndex);
    // Scroll to top of the form section smoothly
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 100);
  };

  // Validation function for mandatory fields
  const validateCurrentStep = () => {
    const newErrors = {};

    switch (currentStep) {
      case 0: // Personal Information - Mandatory
        if (!formData.PersonalInformation.firstName.trim()) {
          newErrors["PersonalInformation.firstName"] = "First name is required";
        }
        if (!formData.PersonalInformation.lastName.trim()) {
          newErrors["PersonalInformation.lastName"] = "Last name is required";
        }
        if (!formData.PersonalInformation.dateOfBirth) {
          newErrors["PersonalInformation.dateOfBirth"] =
            "Date of birth is required";
        }
        if (!formData.PersonalInformation.nationality.trim()) {
          newErrors["PersonalInformation.nationality"] =
            "Nationality is required";
        }
        // Note: passportNumber field is commented out in the form, so not validating it
        break;

      case 1: // Contact Information - Mandatory
        if (!formData.ContactInformation.email.trim()) {
          newErrors["ContactInformation.email"] = "Email is required";
        }
        if (!formData.ContactInformation.mobileNumber.trim()) {
          newErrors["ContactInformation.mobileNumber"] =
            "Mobile number is required";
        }
        if (!formData.ContactInformation.currentAddress.trim()) {
          newErrors["ContactInformation.currentAddress"] =
            "Current address is required";
        }
        // Note: country field is commented out in the form, so not validating it
        break;

      case 2: // Qualifications & Experience - Mandatory fields
        if (!formData.QualificationsAndExperience.cv) {
          newErrors["QualificationsAndExperience.cv"] = "CV/Resume is required";
        }
        if (!formData.QualificationsAndExperience.educationType) {
          newErrors["QualificationsAndExperience.educationType"] =
            "Education type is required";
        }
        // Conditional validation based on education type
        if (
          formData.QualificationsAndExperience.educationType === "university" &&
          !formData.QualificationsAndExperience
            .bachelorOrMasterDegreeCertificate
        ) {
          newErrors[
            "QualificationsAndExperience.bachelorOrMasterDegreeCertificate"
          ] = "Bachelor or Master Degree Certificate is required";
        }
        if (
          formData.QualificationsAndExperience.educationType === "vocational" &&
          !formData.QualificationsAndExperience.vocationalTrainingCertificates
        ) {
          newErrors[
            "QualificationsAndExperience.vocationalTrainingCertificates"
          ] = "Vocational Training (NVQ) Certificates are required";
        }
        break;

      case 3: // Language Skills - Mandatory
        if (!formData.LanguageSkills.germanLanguageLevel) {
          newErrors["LanguageSkills.germanLanguageLevel"] =
            "German language level is required";
        }
        if (!formData.LanguageSkills.englishLanguageLevel) {
          newErrors["LanguageSkills.englishLanguageLevel"] =
            "English language level is required";
        }
        break;

      case 4: // Application Details - Germany Experience and Financial Requirements Mandatory
        if (!formData.ApplicationDetails.previousStayInGermany) {
          newErrors["ApplicationDetails.previousStayInGermany"] =
            "Please specify if you've been to Germany before";
        }
        if (
          formData.ApplicationDetails.previousStayInGermany === "Yes" &&
          !formData.ApplicationDetails.previousVisaType
        ) {
          newErrors["ApplicationDetails.previousVisaType"] =
            "Previous visa type is required";
        }
        if (!formData.ApplicationDetails.applyingWithSpouse) {
          newErrors["ApplicationDetails.applyingWithSpouse"] =
            "Please specify if you're applying with spouse";
        }
        if (!formData.ApplicationDetails.CanEarnLivingInGermany) {
          newErrors["ApplicationDetails.CanEarnLivingInGermany"] =
            "Please specify if you know about Blocked Account";
        }
        if (!formData.ApplicationDetails.aboutYouAndYourNeeds) {
          newErrors["ApplicationDetails.aboutYouAndYourNeeds"] =
            "Please tell us about yourself and your needs";
        }
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };
  // Validation
  const validate = () => {
    const newErrors = {};

    // Personal Information validation - Mandatory
    if (!formData.PersonalInformation.firstName.trim()) {
      newErrors["PersonalInformation.firstName"] = "First name is required.";
    }
    if (!formData.PersonalInformation.lastName.trim()) {
      newErrors["PersonalInformation.lastName"] = "Last name is required.";
    }
    if (!formData.PersonalInformation.dateOfBirth) {
      newErrors["PersonalInformation.dateOfBirth"] =
        "Date of birth is required.";
    }
    if (!formData.PersonalInformation.nationality.trim()) {
      newErrors["PersonalInformation.nationality"] = "Nationality is required.";
    }
    // Note: passportNumber field is commented out in the form, so not validating it

    // Contact Information validation - Mandatory
    if (!formData.ContactInformation.mobileNumber.trim()) {
      newErrors["ContactInformation.mobileNumber"] =
        "Mobile number is required.";
    }
    if (!formData.ContactInformation.email.trim()) {
      newErrors["ContactInformation.email"] = "Email is required.";
    } else if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(formData.ContactInformation.email)
    ) {
      newErrors["ContactInformation.email"] = "Invalid email format.";
    }
    if (!formData.ContactInformation.currentAddress.trim()) {
      newErrors["ContactInformation.currentAddress"] =
        "Current address is required.";
    }
    // Note: country field is commented out in the form, so not validating it

    // Qualifications & Experience validation - Mandatory
    if (!formData.QualificationsAndExperience.cv) {
      newErrors["QualificationsAndExperience.cv"] = "CV/Resume is required";
    }
    if (!formData.QualificationsAndExperience.educationType) {
      newErrors["QualificationsAndExperience.educationType"] =
        "Education type is required";
    }
    // Conditional validation based on education type
    if (
      formData.QualificationsAndExperience.educationType === "university" &&
      !formData.QualificationsAndExperience.bachelorOrMasterDegreeCertificate
    ) {
      newErrors[
        "QualificationsAndExperience.bachelorOrMasterDegreeCertificate"
      ] = "Bachelor or Master Degree Certificate is required";
    }
    if (
      formData.QualificationsAndExperience.educationType === "vocational" &&
      !formData.QualificationsAndExperience.vocationalTrainingCertificates
    ) {
      newErrors["QualificationsAndExperience.vocationalTrainingCertificates"] =
        "Vocational Training (NVQ) Certificates are required";
    }

    // Language Skills validation - Mandatory
    if (!formData.LanguageSkills.germanLanguageLevel) {
      newErrors["LanguageSkills.germanLanguageLevel"] =
        "German language level is required.";
    }
    if (!formData.LanguageSkills.englishLanguageLevel) {
      newErrors["LanguageSkills.englishLanguageLevel"] =
        "English language level is required.";
    }

    // Application Details validation - Mandatory
    if (!formData.ApplicationDetails.previousStayInGermany) {
      newErrors["ApplicationDetails.previousStayInGermany"] =
        "Please specify if you've been to Germany before";
    }
    if (
      formData.ApplicationDetails.previousStayInGermany === "Yes" &&
      !formData.ApplicationDetails.previousVisaType
    ) {
      newErrors["ApplicationDetails.previousVisaType"] =
        "Previous visa type is required";
    }
    if (!formData.ApplicationDetails.applyingWithSpouse) {
      newErrors["ApplicationDetails.applyingWithSpouse"] =
        "Please specify if you're applying with spouse";
    }
    if (!formData.ApplicationDetails.CanEarnLivingInGermany) {
      newErrors["ApplicationDetails.CanEarnLivingInGermany"] =
        "Please specify if you know about Blocked Account";
    }
    if (!formData.ApplicationDetails.aboutYouAndYourNeeds) {
      newErrors["ApplicationDetails.aboutYouAndYourNeeds"] =
        "Please tell us about yourself and your needs";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // File upload helper
  const uploadFileToStorage = async (file, fileName) => {
    try {
      // Validate file
      if (!file) {
        throw new Error("No file provided");
      }

      // Check file size (10MB limit)
      if (file.size > 10 * 1024 * 1024) {
        throw new Error("File size exceeds 10MB limit");
      }

      // Get file extension
      const fileExtension = file.name.split(".").pop();
      const fullFileName = `${fileName}.${fileExtension}`;

      return await uploadToR2({
        bucket: "work_visa_files",
        path: fullFileName,
        file,
      });
    } catch (error) {
      console.error("Error uploading file:", error);
      throw error;
    }
  };

  // Submit form
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Prevent submission if we're in the middle of navigation
    if (isNavigating) {
      return;
    }

    // Only allow submission if we're on the last step
    if (currentStep !== steps.length - 1) {
      return;
    }

    // If we're on the last step and not navigating, allow submission

    if (!validate()) {
      setModalMessage("Please fill the required fields in the form.");
      setIsModalOpen(true);
      return;
    }

    setIsLoading(true);

    try {
      // Upload files to Supabase Storage

      const bachelorOrMasterDegreeCertificateUrl = formData
        .QualificationsAndExperience.bachelorOrMasterDegreeCertificate
        ? await uploadFileToStorage(
            formData.QualificationsAndExperience
              .bachelorOrMasterDegreeCertificate,
            `degree_${Date.now()}`
          )
        : null;

      const vocationalTrainingCertificatesUrl = formData
        .QualificationsAndExperience.vocationalTrainingCertificates
        ? await uploadFileToStorage(
            formData.QualificationsAndExperience.vocationalTrainingCertificates,
            `vocational_${Date.now()}`
          )
        : null;

      const cvUrl = formData.QualificationsAndExperience.cv
        ? await uploadFileToStorage(
            formData.QualificationsAndExperience.cv,
            `cv_${Date.now()}`
          )
        : null;

      const germanCertificateUrl = formData.LanguageSkills.germanCertificate
        ? await uploadFileToStorage(
            formData.LanguageSkills.germanCertificate,
            `german_cert_${Date.now()}`
          )
        : null;

      const englishCertificateUrl = formData.LanguageSkills.englishCertificate
        ? await uploadFileToStorage(
            formData.LanguageSkills.englishCertificate,
            `english_cert_${Date.now()}`
          )
        : null;

      // Prepare data for database - standardize format to match existing records
      const applicationData = {
        // Reference Code
        referenceCode: formData.ApplicationDetails.referenceCode || "",

        // Personal Information
        firstName: formData.PersonalInformation.firstName,
        lastName: formData.PersonalInformation.lastName,
        dateOfBirth: formData.PersonalInformation.dateOfBirth,
        nationality: formData.PersonalInformation.nationality || "",
        // passportNumber: formData.PersonalInformation.passportNumber || "",

        // Contact Information
        mobileNumber: formData.ContactInformation.mobileNumber,
        email: formData.ContactInformation.email,
        currentAddress: formData.ContactInformation.currentAddress || "",
        // country: formData.ContactInformation.country || "",

        // Education & Experience
        educationType: formData.QualificationsAndExperience.educationType || "",
        yearsOfProfessionalExperience:
          formData.QualificationsAndExperience.yearsOfProfessionalExperience ||
          "",
        currentJobTitle:
          formData.QualificationsAndExperience.currentJobTitle || "",

        // Language Skills
        germanLanguageLevel: formData.LanguageSkills.germanLanguageLevel || "",
        englishLanguageLevel:
          formData.LanguageSkills.englishLanguageLevel || "",
        otherLanguages: formData.LanguageSkills.otherLanguages || [],

        // Germany Experience - standardize format
        previousStayInGermany:
          formData.ApplicationDetails.previousStayInGermany || "None",
        previousVisaType: formData.ApplicationDetails.previousVisaType || "",

        // Application Details - convert string to string format
        applyingWithSpouse:
          formData.ApplicationDetails.applyingWithSpouse || "No",
        aboutYouAndYourNeeds:
          formData.ApplicationDetails.aboutYouAndYourNeeds || "",

        // Financial Proof
        CanEarnLivingInGermany:
          formData.ApplicationDetails.CanEarnLivingInGermany || "",

        // File URLs - match existing database field names (without 'Url' suffix)
        bachelorOrMasterDegreeCertificate: bachelorOrMasterDegreeCertificateUrl,
        vocationalTrainingCertificates: vocationalTrainingCertificatesUrl,
        cv: cvUrl,
        germanCertificate: germanCertificateUrl,
        englishCertificate: englishCertificateUrl,

        // Additional fields to match existing format
        applicationDate: new Date().toISOString(),
        MarkasRead: false,
      };

      // The work_visa table expects data to be in a JSON column called 'data'
      // Data format matches existing records in the database
      const { data, error } = await supabase
        .from("work_visa")
        .insert([{ data: JSON.stringify(applicationData) }]);

      if (error) {
        console.error("Database error:", error);
        throw error;
      }

      setModalMessage(
        "Application submitted successfully! We will contact you soon."
      );
      setIsModalOpen(true);

      // Reset form to initial state
      setFormData({
        PersonalInformation: {
          firstName: "",
          lastName: "",
          dateOfBirth: "",
          nationality: "",
          // passportNumber: "",
        },
        ContactInformation: {
          mobileNumber: "",
          email: "",
          currentAddress: "",
          // country: "",
        },
        QualificationsAndExperience: {
          educationType: "",
          bachelorOrMasterDegreeCertificate: null,
          vocationalTrainingCertificates: null,
          cv: null,
          yearsOfProfessionalExperience: "",
          currentJobTitle: "",
        },
        LanguageSkills: {
          germanLanguageLevel: "",
          germanCertificate: null,
          englishLanguageLevel: "",
          englishCertificate: null,
          otherLanguages: [],
        },
        ApplicationDetails: {
          previousStayInGermany: "",
          previousVisaType: "",
          applyingWithSpouse: "",
          CanEarnLivingInGermany: "",
          aboutYouAndYourNeeds: "",
          referenceCode: "",
        },
      });
      setCurrentStep(0);
      setErrors({});
    } catch (error) {
      console.error("Error submitting application:", error);

      let errorMessage = "Error submitting application. Please try again.";

      if (error.message) {
        if (error.message.includes("File size exceeds")) {
          errorMessage =
            "One or more files exceed the 10MB size limit. Please upload smaller files.";
        } else if (error.message.includes("No file provided")) {
          errorMessage = "Please make sure all required files are selected.";
        } else if (error.message.includes("Storage")) {
          errorMessage =
            "Error uploading files. Please check your internet connection and try again.";
        } else if (error.message.includes("Database")) {
          errorMessage = "Error saving application data. Please try again.";
        } else {
          errorMessage = `Error: ${error.message}`;
        }
      }

      setModalMessage(errorMessage);
      setIsModalOpen(true);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-appleGray-50 relative overflow-hidden">
      {/* Floating Background Elements - Hidden on mobile */}
      <div className="hidden sm:block absolute top-32 left-10 w-20 h-20 bg-sky-400/10 rounded-full animate-float"></div>
      <div
        className="hidden sm:block absolute top-64 right-16 w-16 h-16 bg-sky-500/15 rounded-2xl animate-float"
        style={{ animationDelay: "1s" }}
      ></div>
      <div
        className="hidden lg:block absolute top-96 left-20 w-12 h-12 bg-sky-600/20 rounded-full animate-float"
        style={{ animationDelay: "2s" }}
      ></div>
      <div
        className="hidden lg:block absolute top-80 right-32 w-8 h-8 bg-sky-400/25 rounded-full animate-float"
        style={{ animationDelay: "3s" }}
      ></div>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-appleGray-50 via-white to-appleGray-100 pt-20 sm:pt-24 pb-6 sm:pb-8">
        <div className="absolute inset-0 bg-gradient-to-r from-sky-500/5 via-transparent to-sky-600/5"></div>

        <div className="container-apple text-center relative z-10 px-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-sky-500 to-sky-600 rounded-3xl flex items-center justify-center mx-auto mb-6 sm:mb-8 shadow-soft">
            <FaUserTie className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-6xl font-bold text-appleGray-900 mb-4 sm:mb-6">
            Work Visa
            <span className="block text-gradient bg-gradient-to-r from-sky-500 to-sky-600 bg-clip-text text-transparent">
              Application
            </span>
          </h1>
          <p className="text-lg sm:text-xl text-appleGray-600 max-w-2xl mx-auto mb-6 sm:mb-8 px-4">
            Start your career journey abroad. Complete your work visa
            application in simple steps.
          </p>

          {/* Progress indicator */}
          <div className="max-w-4xl mx-auto mb-2 px-4">
            <div className="flex items-center justify-between">
              {steps.map((step, index) => (
                <div key={step.id} className="flex items-center">
                  <div
                    className={`w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 rounded-full flex items-center justify-center cursor-pointer transition-all duration-300 ${
                      index <= currentStep
                        ? "bg-sky-500 text-white shadow-lg"
                        : "bg-appleGray-200 text-appleGray-400"
                    }`}
                    onClick={() => goToStep(index)}
                    title={step.title}
                  >
                    {index < currentStep ? (
                      <FaCheckCircle className="w-3 h-3 sm:w-4 sm:h-4 lg:w-5 lg:h-5" />
                    ) : (
                      <step.icon className="w-3 h-3 sm:w-4 sm:h-4 lg:w-5 lg:h-5" />
                    )}
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={`h-1 w-6 sm:w-12 lg:w-16 xl:w-24 mx-1 sm:mx-2 transition-all duration-300 ${
                        index < currentStep ? "bg-sky-500" : "bg-appleGray-200"
                      }`}
                    ></div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Form Section */}
      <section className="py-6 sm:py-8 relative">
        <div className="container-apple px-4">
          <div className="max-w-4xl mx-auto">
            <div className="bg-white rounded-3xl shadow-large p-6 sm:p-8 lg:p-12 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-sky-400/10 to-sky-600/10 rounded-full -translate-y-16 translate-x-16"></div>

              <form
                onSubmit={(e) => {
                  // Prevent submission during navigation
                  if (isNavigating) {
                    e.preventDefault();
                    return;
                  }

                  handleSubmit(e);
                }}
                onKeyDown={(e) => {
                  // Prevent Enter key from submitting form unless on last step
                  if (e.key === "Enter" && currentStep !== steps.length - 1) {
                    e.preventDefault();
                  }
                }}
              >
                {/* Step Content */}
                <div className="min-h-[400px] sm:min-h-[500px]">
                  {renderStepContent()}
                </div>

                {/* Navigation Buttons */}
                <div className="flex flex-col sm:flex-row justify-between items-center mt-8 sm:mt-12 pt-6 sm:pt-8 border-t border-appleGray-100 gap-4 sm:gap-0">
                  <button
                    type="button"
                    onClick={prevStep}
                    disabled={currentStep === 0}
                    className={`flex items-center justify-center space-x-2 px-6 py-3 rounded-2xl font-semibold transition-all duration-300 w-full sm:w-auto order-2 sm:order-1 ${
                      currentStep === 0
                        ? "bg-appleGray-100 text-appleGray-400 cursor-not-allowed"
                        : "bg-appleGray-200 text-appleGray-700 hover:bg-appleGray-300 btn-apple-hover"
                    }`}
                  >
                    <FaArrowLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>

                  <div className="text-sm text-appleGray-500 order-1 sm:order-2">
                    Step {currentStep + 1} of {steps.length}
                  </div>

                  {currentStep === steps.length - 1 ? (
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="flex items-center justify-center space-x-2 bg-gradient-to-r from-sky-500 to-sky-600 text-white px-8 py-3 rounded-2xl font-semibold hover:from-sky-600 hover:to-sky-700 transition-all duration-300 btn-apple-hover shadow-soft w-full sm:w-auto order-3"
                    >
                      {isLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <span>Submit Application</span>
                          <FaCheckCircle className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={nextStep}
                      className="flex items-center justify-center space-x-2 bg-gradient-to-r from-sky-500 to-sky-600 text-white px-6 py-3 rounded-2xl font-semibold hover:from-sky-600 hover:to-sky-700 transition-all duration-300 btn-apple-hover shadow-soft w-full sm:w-auto order-3"
                    >
                      <span>Next</span>
                      <FaArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Help Section */}
      <section className="py-12 sm:py-16 bg-gradient-to-br from-sky-500/5 to-sky-600/5 relative">
        <div className="container-apple text-center px-4">
          <div className="max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-appleGray-900 mb-4">
              Need Help?
            </h2>
            <p className="text-appleGray-600 mb-6 sm:mb-8">
              Our team is here to assist you with your work visa application
              process.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href="tel:+94701234567"
                className="flex items-center justify-center space-x-2 bg-white text-sky-600 px-6 py-3 rounded-2xl font-semibold hover:bg-appleGray-50 transition-all duration-300 btn-apple-hover shadow-soft w-full sm:w-auto"
              >
                <FaPhone className="w-4 h-4" />
                <span>Call Us</span>
              </a>
              <a
                href="mailto:info@gidzunipath.com"
                className="flex items-center justify-center space-x-2 bg-sky-500 text-white px-6 py-3 rounded-2xl font-semibold hover:bg-sky-600 transition-all duration-300 btn-apple-hover shadow-soft w-full sm:w-auto"
              >
                <FaEnvelope className="w-4 h-4" />
                <span>Email Us</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-3xl p-8 max-w-md mx-4 shadow-large">
            <div className="text-center">
              <div className="w-16 h-16 bg-sky-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <FaCheckCircle className="w-8 h-8 text-sky-500" />
              </div>
              <p className="text-appleGray-800 mb-6">{modalMessage}</p>
              <button
                onClick={() => setIsModalOpen(false)}
                className="bg-gradient-to-r from-sky-500 to-sky-600 text-white px-6 py-3 rounded-2xl font-semibold hover:from-sky-600 hover:to-sky-700 transition-all duration-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // Render step content based on current step
  function renderStepContent() {
    switch (currentStep) {
      case 0:
        return renderPersonalInformation();
      case 1:
        return renderContactInformation();
      case 2:
        return renderQualificationsAndExperience();
      case 3:
        return renderLanguageSkills();
      case 4:
        return renderApplicationDetails();
      default:
        return null;
    }
  }

  function renderPersonalInformation() {
    return (
      <div className="space-y-6">
        <div className="text-center mb-6 sm:mb-8">
          <FaUser className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-sky-500 mx-auto mb-3 sm:mb-4" />
          <h3 className="text-xl sm:text-2xl font-bold text-appleGray-900 mb-2">
            Personal Information
          </h3>
          <p className="text-appleGray-600 text-sm sm:text-base">
            Tell us about yourself
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              First Name *
            </label>
            <input
              type="text"
              value={formData.PersonalInformation.firstName}
              onChange={(e) =>
                handleInputChange(
                  "PersonalInformation",
                  "firstName",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your first name"
              required
            />
            {errors["PersonalInformation.firstName"] && (
              <p className="text-red-500 text-sm mt-1">
                {errors["PersonalInformation.firstName"]}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Last Name *
            </label>
            <input
              type="text"
              value={formData.PersonalInformation.lastName}
              onChange={(e) =>
                handleInputChange(
                  "PersonalInformation",
                  "lastName",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your last name"
              required
            />
            {errors["PersonalInformation.lastName"] && (
              <p className="text-red-500 text-sm mt-1">
                {errors["PersonalInformation.lastName"]}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Date of Birth *
            </label>
            <input
              type="date"
              value={formData.PersonalInformation.dateOfBirth}
              onChange={(e) =>
                handleInputChange(
                  "PersonalInformation",
                  "dateOfBirth",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              max={new Date().toISOString().split("T")[0]}
              required
            />
            {errors["PersonalInformation.dateOfBirth"] && (
              <p className="text-red-500 text-sm mt-1">
                {errors["PersonalInformation.dateOfBirth"]}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Nationality
            </label>
            <input
              type="text"
              value={formData.PersonalInformation.nationality}
              onChange={(e) =>
                handleInputChange(
                  "PersonalInformation",
                  "nationality",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your nationality"
            />
          </div>

          {/* <div className="md:col-span-2">
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Passport Number
            </label>
            <input
              type="text"
              value={formData.PersonalInformation.passportNumber}
              onChange={(e) =>
                handleInputChange(
                  "PersonalInformation",
                  "passportNumber",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your passport number"
            />
          </div> */}
        </div>
      </div>
    );
  }

  function renderContactInformation() {
    return (
      <div className="space-y-6">
        <div className="text-center mb-6 sm:mb-8">
          <FaPhone className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-sky-500 mx-auto mb-3 sm:mb-4" />
          <h3 className="text-xl sm:text-2xl font-bold text-appleGray-900 mb-2">
            Contact Information
          </h3>
          <p className="text-appleGray-600 text-sm sm:text-base">
            How can we reach you?
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Mobile Number *
            </label>
            <input
              type="tel"
              value={formData.ContactInformation.mobileNumber}
              onChange={(e) =>
                handleInputChange(
                  "ContactInformation",
                  "mobileNumber",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your mobile number"
              required
            />
            {errors["ContactInformation.mobileNumber"] && (
              <p className="text-red-500 text-sm mt-1">
                {errors["ContactInformation.mobileNumber"]}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Email Address *
            </label>
            <input
              type="email"
              value={formData.ContactInformation.email}
              onChange={(e) =>
                handleInputChange("ContactInformation", "email", e.target.value)
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your email address"
              required
            />
            {errors["ContactInformation.email"] && (
              <p className="text-red-500 text-sm mt-1">
                {errors["ContactInformation.email"]}
              </p>
            )}
          </div>

          {/* <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Country
            </label>
            <input
              type="text"
              value={formData.ContactInformation.country}
              onChange={(e) =>
                handleInputChange(
                  "ContactInformation",
                  "country",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your country"
            />
          </div> */}

          <div className="md:col-span-2">
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Current Address
            </label>
            <textarea
              value={formData.ContactInformation.currentAddress}
              onChange={(e) =>
                handleInputChange(
                  "ContactInformation",
                  "currentAddress",
                  e.target.value
                )
              }
              rows={3}
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter your current address"
            />
          </div>
        </div>
      </div>
    );
  }

  function renderQualificationsAndExperience() {
    return (
      <div className="space-y-6">
        <div className="text-center mb-6 sm:mb-8">
          <FaBriefcase className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-sky-500 mx-auto mb-3 sm:mb-4" />
          <h3 className="text-xl sm:text-2xl font-bold text-appleGray-900 mb-2">
            Qualifications & Experience
          </h3>
          <p className="text-appleGray-600 text-sm sm:text-base">
            Your education and work background
          </p>
        </div>
        {/* Document Uploads */}
        <div className="grid grid-cols-1 gap-6">
          {/* CV Upload - First */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              1. CV (Resume) Upload
            </h4>

            <div>
              <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                CV/Resume *
              </label>
              <div className="border-2 border-dashed border-appleGray-300 rounded-2xl p-4 sm:p-6 text-center hover:border-sky-500 transition-all duration-200">
                <FaFileUpload className="w-6 h-6 sm:w-8 sm:h-8 text-appleGray-400 mx-auto mb-3 sm:mb-4" />
                <input
                  type="file"
                  onChange={(e) =>
                    handleFileChange(
                      "QualificationsAndExperience",
                      "cv",
                      e.target.files[0]
                    )
                  }
                  className="hidden"
                  id="cv-upload"
                  accept=".pdf,.doc,.docx"
                />
                <label
                  htmlFor="cv-upload"
                  className="cursor-pointer text-sky-500 hover:text-sky-600 font-semibold"
                >
                  {formData.QualificationsAndExperience.cv?.name ||
                    "Upload CV/Resume"}
                </label>
                <p className="text-sm text-appleGray-500 mt-2">
                  PDF, DOC, DOCX up to 10MB
                </p>
              </div>
              {errors["QualificationsAndExperience.cv"] && (
                <p className="text-red-500 text-sm mt-1">
                  {errors["QualificationsAndExperience.cv"]}
                </p>
              )}
            </div>
          </div>

          {/* Education Type Selection - Second */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              2. Education Qualification Upload
            </h4>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  Select Your Education Type *
                </label>
                <select
                  value={formData.QualificationsAndExperience.educationType}
                  onChange={(e) =>
                    handleInputChange(
                      "QualificationsAndExperience",
                      "educationType",
                      e.target.value
                    )
                  }
                  className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
                >
                  <option value="">Choose education type</option>
                  <option value="university">
                    University Bachelor or Masters
                  </option>
                  <option value="vocational">Vocational Training (NVQ)</option>
                </select>
              </div>

              {/* University Degree Upload */}
              {formData.QualificationsAndExperience.educationType ===
                "university" && (
                <div>
                  <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                    Bachelor or Master Degree Certificate *
                  </label>
                  <div className="border-2 border-dashed border-appleGray-300 rounded-2xl p-4 sm:p-6 text-center hover:border-sky-500 transition-all duration-200">
                    <FaFileUpload className="w-6 h-6 sm:w-8 sm:h-8 text-appleGray-400 mx-auto mb-3 sm:mb-4" />
                    <input
                      type="file"
                      onChange={(e) =>
                        handleFileChange(
                          "QualificationsAndExperience",
                          "bachelorOrMasterDegreeCertificate",
                          e.target.files[0]
                        )
                      }
                      className="hidden"
                      id="degree-upload"
                      accept=".pdf,.jpg,.jpeg,.png"
                    />
                    <label
                      htmlFor="degree-upload"
                      className="cursor-pointer text-sky-500 hover:text-sky-600 font-semibold"
                    >
                      {formData.QualificationsAndExperience
                        .bachelorOrMasterDegreeCertificate?.name ||
                        "Upload Degree Certificate"}
                    </label>
                    <p className="text-sm text-appleGray-500 mt-2">
                      PDF, JPG, PNG up to 10MB
                    </p>
                  </div>
                </div>
              )}

              {/* Vocational Training Upload */}
              {formData.QualificationsAndExperience.educationType ===
                "vocational" && (
                <div>
                  <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                    Vocational Training (NVQ) Certificates *
                  </label>
                  <div className="border-2 border-dashed border-appleGray-300 rounded-2xl p-4 sm:p-6 text-center hover:border-sky-500 transition-all duration-200">
                    <FaFileUpload className="w-6 h-6 sm:w-8 sm:h-8 text-appleGray-400 mx-auto mb-3 sm:mb-4" />
                    <input
                      type="file"
                      onChange={(e) =>
                        handleFileChange(
                          "QualificationsAndExperience",
                          "vocationalTrainingCertificates",
                          e.target.files[0]
                        )
                      }
                      className="hidden"
                      id="vocational-upload"
                      accept=".pdf,.jpg,.jpeg,.png"
                    />
                    <label
                      htmlFor="vocational-upload"
                      className="cursor-pointer text-sky-500 hover:text-sky-600 font-semibold"
                    >
                      {formData.QualificationsAndExperience
                        .vocationalTrainingCertificates?.name ||
                        "Upload Vocational (NVQ) Certificates"}
                    </label>
                    <p className="text-sm text-appleGray-500 mt-2">
                      PDF, JPG, PNG up to 10MB
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Work Experience */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              Work Experience
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  Years of Professional Experience
                </label>
                <select
                  value={
                    formData.QualificationsAndExperience
                      .yearsOfProfessionalExperience
                  }
                  onChange={(e) =>
                    handleInputChange(
                      "QualificationsAndExperience",
                      "yearsOfProfessionalExperience",
                      e.target.value
                    )
                  }
                  className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
                >
                  <option value="">Select experience</option>
                  <option value="0-1">0-1 years</option>
                  <option value="1-3">1-3 years</option>
                  <option value="3-5">3-5 years</option>
                  <option value="5-10">5-10 years</option>
                  <option value="10+">10+ years</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  Current Job Title
                </label>
                <input
                  type="text"
                  value={formData.QualificationsAndExperience.currentJobTitle}
                  onChange={(e) =>
                    handleInputChange(
                      "QualificationsAndExperience",
                      "currentJobTitle",
                      e.target.value
                    )
                  }
                  className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
                  placeholder="Enter your current job title"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderLanguageSkills() {
    return (
      <div className="space-y-6">
        <div className="text-center mb-6 sm:mb-8">
          <FaLanguage className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-sky-500 mx-auto mb-3 sm:mb-4" />
          <h3 className="text-xl sm:text-2xl font-bold text-appleGray-900 mb-2">
            Language Skills
          </h3>
          <p className="text-appleGray-600 text-sm sm:text-base">
            Your language proficiency levels
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* German Language Skills */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              German Language
            </h4>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  German Language Level
                </label>
                <select
                  value={formData.LanguageSkills.germanLanguageLevel}
                  onChange={(e) =>
                    handleInputChange(
                      "LanguageSkills",
                      "germanLanguageLevel",
                      e.target.value
                    )
                  }
                  className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
                >
                  <option value="">Select level</option>
                  <option value="A1">A1 - Beginner</option>
                  <option value="A2">A2 - Elementary</option>
                  <option value="B1">B1 - Intermediate</option>
                  <option value="B2">B2 - Upper Intermediate</option>
                  <option value="C1">C1 - Advanced</option>
                  <option value="C2">C2 - Proficient</option>
                  <option value="Native">Native Speaker</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  German Certificate (Optional)
                </label>
                <div className="border-2 border-dashed border-appleGray-300 rounded-2xl p-4 text-center hover:border-sky-500 transition-all duration-200">
                  <input
                    type="file"
                    onChange={(e) =>
                      handleFileChange(
                        "LanguageSkills",
                        "germanCertificate",
                        e.target.files[0]
                      )
                    }
                    className="hidden"
                    id="german-cert-upload"
                    accept=".pdf,.jpg,.jpeg,.png"
                  />
                  <label
                    htmlFor="german-cert-upload"
                    className="cursor-pointer text-sky-500 hover:text-sky-600 font-semibold text-sm"
                  >
                    {formData.LanguageSkills.germanCertificate?.name ||
                      "Upload German Certificate"}
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* English Language Skills */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              English Language
            </h4>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  English Language Level
                </label>
                <select
                  value={formData.LanguageSkills.englishLanguageLevel}
                  onChange={(e) =>
                    handleInputChange(
                      "LanguageSkills",
                      "englishLanguageLevel",
                      e.target.value
                    )
                  }
                  className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
                >
                  <option value="">Select level</option>
                  <option value="A1">A1 - Beginner</option>
                  <option value="A2">A2 - Elementary</option>
                  <option value="B1">B1 - Intermediate</option>
                  <option value="B2">B2 - Upper Intermediate</option>
                  <option value="C1">C1 - Advanced</option>
                  <option value="C2">C2 - Proficient</option>
                  <option value="Native">Native Speaker</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  English Certificate (Optional)
                </label>
                <div className="border-2 border-dashed border-appleGray-300 rounded-2xl p-4 text-center hover:border-sky-500 transition-all duration-200">
                  <input
                    type="file"
                    onChange={(e) =>
                      handleFileChange(
                        "LanguageSkills",
                        "englishCertificate",
                        e.target.files[0]
                      )
                    }
                    className="hidden"
                    id="english-cert-upload"
                    accept=".pdf,.jpg,.jpeg,.png"
                  />
                  <label
                    htmlFor="english-cert-upload"
                    className="cursor-pointer text-sky-500 hover:text-sky-600 font-semibold text-sm"
                  >
                    {formData.LanguageSkills.englishCertificate?.name ||
                      "Upload English Certificate"}
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderApplicationDetails() {
    return (
      <div className="space-y-6">
        <div className="text-center mb-6 sm:mb-8">
          <FaFileUpload className="w-8 h-8 sm:w-10 sm:h-10 lg:w-12 lg:h-12 text-sky-500 mx-auto mb-3 sm:mb-4" />
          <h3 className="text-xl sm:text-2xl font-bold text-appleGray-900 mb-2">
            Application Details
          </h3>
          <p className="text-appleGray-600 text-sm sm:text-base">
            Additional information and requirements for your application
          </p>
        </div>

        <div className="space-y-6">
          {/* Germany Experience Section */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              Germany Experience
            </h4>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  Have you been to Germany before?
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {["Yes", "No"].map((option) => (
                    <label
                      key={option}
                      className="flex items-center space-x-3 p-4 border border-appleGray-200 rounded-2xl hover:bg-appleGray-50 cursor-pointer transition-all duration-200"
                    >
                      <input
                        type="radio"
                        name="previousStayInGermany"
                        value={option}
                        checked={
                          formData.ApplicationDetails.previousStayInGermany ===
                          option
                        }
                        onChange={(e) =>
                          handleInputChange(
                            "ApplicationDetails",
                            "previousStayInGermany",
                            e.target.value
                          )
                        }
                        className="w-4 h-4 text-sky-500 border-appleGray-300 focus:ring-sky-500"
                      />
                      <span className="text-appleGray-700">{option}</span>
                    </label>
                  ))}
                </div>
              </div>

              {formData.ApplicationDetails.previousStayInGermany === "Yes" && (
                <div>
                  <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                    Previous Visa Type
                  </label>
                  <select
                    value={formData.ApplicationDetails.previousVisaType}
                    onChange={(e) =>
                      handleInputChange(
                        "ApplicationDetails",
                        "previousVisaType",
                        e.target.value
                      )
                    }
                    className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
                  >
                    <option value="">Select visa type</option>
                    <option value="Tourist">Tourist Visa</option>
                    <option value="Student">Student Visa</option>
                    <option value="Work">Work Visa</option>
                    <option value="Business">Business Visa</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              )}

              {/* Applying with Spouse Question */}
              <div>
                <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                  Are you applying with your spouse/partner? (A spouse is a
                  legally married partner)
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {["Yes", "No"].map((option) => (
                    <label
                      key={option}
                      className="flex items-center space-x-3 p-4 border border-appleGray-200 rounded-2xl hover:bg-appleGray-50 cursor-pointer transition-all duration-200"
                    >
                      <input
                        type="radio"
                        name="applyingWithSpouse"
                        value={option}
                        checked={
                          formData.ApplicationDetails.applyingWithSpouse ===
                          option
                        }
                        onChange={(e) =>
                          handleInputChange(
                            "ApplicationDetails",
                            "applyingWithSpouse",
                            e.target.value
                          )
                        }
                        className="w-4 h-4 text-sky-500 border-appleGray-300 focus:ring-sky-500"
                      />
                      <span className="text-appleGray-700">{option}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Financial Proof Section */}
          <div className="bg-appleGray-50 p-6 rounded-2xl">
            <h4 className="text-lg font-semibold text-appleGray-800 mb-4">
              Financial Requirements
            </h4>
            <div>
              <label className="block text-sm font-semibold text-appleGray-700 mb-2">
                Do you know about Blocked Account?
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {["Yes", "No"].map((option) => (
                  <label
                    key={option}
                    className="flex items-center space-x-3 p-4 border border-appleGray-200 rounded-2xl hover:bg-appleGray-50 cursor-pointer transition-all duration-200"
                  >
                    <input
                      type="radio"
                      name="canEarnLivingWork"
                      value={option}
                      checked={
                        formData.ApplicationDetails.CanEarnLivingInGermany ===
                        option
                      }
                      onChange={(e) =>
                        handleInputChange(
                          "ApplicationDetails",
                          "CanEarnLivingInGermany",
                          e.target.value
                        )
                      }
                      className="w-4 h-4 text-sky-500 border-appleGray-300 focus:ring-sky-500"
                    />
                    <span className="text-appleGray-700 font-medium">
                      {option}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* About You Section */}
          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              About You and Your Needs
            </label>
            <textarea
              value={formData.ApplicationDetails.aboutYouAndYourNeeds}
              onChange={(e) =>
                handleInputChange(
                  "ApplicationDetails",
                  "aboutYouAndYourNeeds",
                  e.target.value
                )
              }
              rows={6}
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Tell us about yourself, your career goals, and what kind of support you need for your work visa application..."
            />
            <p className="text-sm text-appleGray-500 mt-2">
              This helps us provide you with the best possible assistance
            </p>
          </div>

          {/* Reference Code Section */}
          <div>
            <label className="block text-sm font-semibold text-appleGray-700 mb-2">
              Reference Code (Optional)
            </label>
            <input
              type="text"
              value={formData.ApplicationDetails.referenceCode}
              onChange={(e) =>
                handleInputChange(
                  "ApplicationDetails",
                  "referenceCode",
                  e.target.value
                )
              }
              className="w-full px-4 py-3 border border-appleGray-200 rounded-2xl focus:ring-2 focus:ring-sky-500 focus:border-transparent transition-all duration-200"
              placeholder="Enter reference code if you have one from our consultation"
            />
            <p className="text-sm text-appleGray-500 mt-2">
              If you received a reference code during consultation, enter it
              here
            </p>
          </div>
        </div>
      </div>
    );
  }
};

export default WorkVisaApplicationForm;
