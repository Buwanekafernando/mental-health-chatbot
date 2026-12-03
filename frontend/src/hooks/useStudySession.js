import { useContext } from "react";
import StudySessionContext from "../context/studySessionStateContext";

export default function useStudySession() { return useContext(StudySessionContext); }
