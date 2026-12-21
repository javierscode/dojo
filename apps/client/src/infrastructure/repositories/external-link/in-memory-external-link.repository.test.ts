import { externalLinkRepositoryConformance } from "./external-link.repository.conformance";
import { layer } from "./in-memory-external-link.repository";

externalLinkRepositoryConformance(() => layer);
