import { connectionRepositoryConformance } from "./connection.repository.conformance";
import { layer } from "./in-memory-connection.repository";

connectionRepositoryConformance(layer);
