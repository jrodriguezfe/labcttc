import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
    collection,
    doc,
    getDoc,
    getFirestore,
    serverTimestamp,
    writeBatch
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBR88EcYJPL3xIdr5X_p8cx2TEjz7LuzpM",
    authDomain: "lab-cttc.firebaseapp.com",
    projectId: "lab-cttc",
    storageBucket: "lab-cttc.appspot.com",
    messagingSenderId: "588785890026",
    appId: "1:588785890026:web:27ec4ea43a8a749989dd93"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const surveyDialog = document.getElementById("encuesta");
const surveyForm = document.getElementById("satisfactionForm");
const rucInput = document.getElementById("surveyRuc");
const companyInput = document.getElementById("surveyCompany");
const contactInput = document.getElementById("surveyContact");
const dateTimeInput = document.getElementById("surveyDateTime");
const lookupMessage = document.getElementById("rucLookupMessage");
const resultMessage = document.getElementById("surveyResult");
const submitButton = document.getElementById("submitSurvey");
const copySurveyLinkButton = document.getElementById("copySurveyLink");
const surveyDirectLink = document.getElementById("surveyDirectLink");
const surveyLinkMessage = document.getElementById("surveyLinkMessage");

let lastLookupRuc = "";
let namesLoadedFromPreviousSurvey = false;
let submissionInProgress = false;

function getLocalDateTimeValue(date) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
}

function setLookupMessage(message, isError) {
    lookupMessage.textContent = message;
    lookupMessage.style.color = isError ? "#a52b2b" : "";
}

function openSurvey() {
    dateTimeInput.value = getLocalDateTimeValue(new Date());
    resultMessage.textContent = "";
    resultMessage.dataset.state = "";
    if (!surveyDialog.open) surveyDialog.showModal();
}

async function lookupPreviousSurvey() {
    const ruc = rucInput.value.trim();
    if (!/^\d{11}$/.test(ruc)) {
        lastLookupRuc = "";
        setLookupMessage("Ingrese un RUC válido de 11 dígitos para buscar registros anteriores.", true);
        return false;
    }

    if (ruc === lastLookupRuc) return true;

    setLookupMessage("Buscando datos registrados para este RUC…", false);
    try {
        const previousSurveySnapshot = await getDoc(doc(db, "encuestas_ruc", ruc));

        lastLookupRuc = ruc;
        if (!previousSurveySnapshot.exists()) {
            namesLoadedFromPreviousSurvey = false;
            setLookupMessage("No hay una encuesta anterior para este RUC. Ingrese los datos de la empresa y contacto.", false);
            return true;
        }

        const previousSurvey = previousSurveySnapshot.data();
        companyInput.value = previousSurvey.empresa || "";
        contactInput.value = previousSurvey.contacto || "";
        namesLoadedFromPreviousSurvey = true;
        setLookupMessage("Se encontraron datos de una encuesta anterior; puede actualizarlos si es necesario.", false);
        return true;
    } catch (error) {
        console.error("No se pudieron consultar encuestas anteriores.", error);
        lastLookupRuc = ruc;
        namesLoadedFromPreviousSurvey = false;
        setLookupMessage("No se pudieron consultar datos previos. Ingrese empresa y contacto manualmente; puede continuar con la encuesta.", false);
        return true;
    }
}

document.querySelectorAll("[data-open-survey]").forEach((button) => {
    button.addEventListener("click", openSurvey);
});

copySurveyLinkButton.addEventListener("click", async () => {
    const directLink = new URL(window.location.href);
    directLink.hash = "encuesta";
    surveyDirectLink.value = directLink.href;

    try {
        await navigator.clipboard.writeText(directLink.href);
        surveyLinkMessage.textContent = "Enlace directo copiado.";
    } catch (error) {
        console.error("No se pudo copiar automáticamente el enlace.", error);
        surveyDirectLink.hidden = false;
        surveyDirectLink.focus();
        surveyDirectLink.select();
        surveyLinkMessage.textContent = "No se pudo copiar automáticamente. Copie el enlace mostrado.";
    }
});

window.addEventListener("hashchange", () => {
    if (window.location.hash === "#encuesta") openSurvey();
});

if (window.location.hash === "#encuesta") openSurvey();

document.querySelectorAll("[data-close-survey]").forEach((button) => {
    button.addEventListener("click", () => surveyDialog.close());
});

surveyDialog.addEventListener("click", (event) => {
    if (event.target === surveyDialog) surveyDialog.close();
});

rucInput.addEventListener("input", () => {
    const hadPreviousLookup = Boolean(lastLookupRuc);
    lastLookupRuc = "";
    if (namesLoadedFromPreviousSurvey || hadPreviousLookup) {
        companyInput.value = "";
        contactInput.value = "";
        namesLoadedFromPreviousSurvey = false;
    }
    setLookupMessage("", false);
});

rucInput.addEventListener("blur", lookupPreviousSurvey);

surveyForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submissionInProgress) return;

    resultMessage.textContent = "";
    resultMessage.dataset.state = "";
    submissionInProgress = true;
    submitButton.disabled = true;
    submitButton.textContent = "Enviando…";

    try {
        if (!(await lookupPreviousSurvey())) return;

        const formData = new FormData(surveyForm);
        dateTimeInput.value = getLocalDateTimeValue(new Date());
        const payload = {
            ruc: rucInput.value.trim(),
            empresa: formData.get("empresa").trim(),
            contacto: formData.get("contacto").trim(),
            fechaHora: serverTimestamp(),
            fechaHoraLocal: dateTimeInput.value,
            sugerencias: formData.get("sugerencias").trim(),
            frecuenciaAnual: formData.get("frecuenciaAnual"),
            calificaciones: {
                atencion: Number(formData.get("atencion")),
                servicioOfertado: Number(formData.get("servicioOfertado")),
                plazos: Number(formData.get("plazos")),
                resultados: Number(formData.get("resultados")),
                comparacion: Number(formData.get("comparacion"))
            }
        };

        const surveyRef = doc(collection(db, "encuestas"));
        const lookupRef = doc(db, "encuestas_ruc", payload.ruc);
        const batch = writeBatch(db);
        batch.set(surveyRef, payload);
        batch.set(lookupRef, {
            empresa: payload.empresa,
            contacto: payload.contacto,
            surveyId: surveyRef.id
        });
        await batch.commit();
        surveyForm.reset();
        lastLookupRuc = "";
        namesLoadedFromPreviousSurvey = false;
        dateTimeInput.value = getLocalDateTimeValue(new Date());
        setLookupMessage("", false);
        resultMessage.textContent = "Gracias. Su encuesta se guardó correctamente.";
        resultMessage.dataset.state = "success";
    } catch (error) {
        console.error("No se pudo procesar la encuesta.", error);
        resultMessage.textContent = error.code === "permission-denied"
            ? "Firebase rechazó el envío. Verifique que las reglas públicas de firestore.rules estén desplegadas."
            : "No fue posible guardar la encuesta. Verifique la conexión e intente nuevamente.";
        resultMessage.dataset.state = "error";
    } finally {
        submissionInProgress = false;
        submitButton.disabled = false;
        submitButton.textContent = "Enviar encuesta";
    }
});
