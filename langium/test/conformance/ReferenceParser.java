import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.eclipse.emf.ecore.*;
import org.eclipse.m2m.atl.engine.parser.AtlParser;

/**
 * Parses ATL sources with the parser of Eclipse ATL and writes one JSON line per source, with its
 * syntax tree and the problems found. See README.md.
 */
public class ReferenceParser {

    private static final Set<String> IGNORED = Set.of("location", "commentsBefore", "commentsAfter", "mapsTo");

    public static void main(String[] args) throws Exception {
        Map<String, byte[]> sources = new LinkedHashMap<>();
        Path input = Path.of(args[0]);
        if (Files.isDirectory(input)) {
            try (var files = Files.walk(input)) {
                for (Path file : files.filter(f -> f.toString().endsWith(".atl") && Files.isRegularFile(f)).sorted().toList()) {
                    sources.put(input.relativize(file).toString(), Files.readAllBytes(file));
                }
            }
        } else {
            for (String part : ("\n" + Files.readString(input)).split("\n=== ")) {
                if (!part.isBlank()) {
                    int eol = part.indexOf('\n');
                    sources.put(part.substring(0, eol), part.substring(eol + 1).getBytes(StandardCharsets.UTF_8));
                }
            }
        }
        // The parser prints the problems too
        System.setOut(new PrintStream(OutputStream.nullOutputStream()));
        try (PrintWriter out = new PrintWriter(args[1], StandardCharsets.UTF_8)) {
            for (var source : sources.entrySet()) {
                EObject[] result = AtlParser.getDefault().parseWithProblems(new ByteArrayInputStream(source.getValue()));
                StringBuilder json = new StringBuilder("{\"name\":");
                string(json, source.getKey());
                json.append(",\"problems\":[");
                for (int i = 1; i < result.length; i++) {
                    json.append(i > 1 ? "," : "");
                    string(json, get(result[i], "location") + " " + get(result[i], "description"));
                }
                json.append("]");
                if (result.length == 1 && result[0] != null) {
                    json.append(",\"ast\":");
                    node(json, result[0]);
                }
                out.print(json.append("}\n"));
            }
        }
    }

    private static Object get(EObject object, String feature) {
        EStructuralFeature f = object.eClass().getEStructuralFeature(feature);
        return f == null ? null : object.eGet(f);
    }

    private static void node(StringBuilder json, EObject object) {
        json.append("{\"$type\":");
        string(json, object.eClass().getName());
        for (EStructuralFeature feature : object.eClass().getEAllStructuralFeatures()) {
            boolean derived = feature instanceof EReference r
                    && (r.isContainer() || !r.isContainment() && r.isMany() && r.getEOpposite() != null);
            if (!object.eIsSet(feature) || derived || IGNORED.contains(feature.getName())) {
                continue;
            }
            json.append(',');
            string(json, feature.getName());
            json.append(':');
            if (feature.isMany()) {
                String separator = "[";
                for (Object value : (List<?>) object.eGet(feature)) {
                    json.append(separator);
                    value(json, feature, value);
                    separator = ",";
                }
                json.append(']');
            } else {
                value(json, feature, object.eGet(feature));
            }
        }
        json.append('}');
    }

    private static void value(StringBuilder json, EStructuralFeature feature, Object value) {
        if (feature instanceof EReference reference && !reference.isContainment()) {
            Object name = get((EObject) value, "varName");
            json.append("{\"$ref\":");
            string(json, String.valueOf(name != null ? name : get((EObject) value, "name")));
            json.append('}');
        } else if (value instanceof EObject object) {
            node(json, object);
        } else if (value instanceof String s) {
            string(json, s);
        } else {
            json.append(value);
        }
    }

    private static void string(StringBuilder json, String value) {
        json.append('"');
        for (char c : value.toCharArray()) {
            if (c == '"' || c == '\\') {
                json.append('\\').append(c);
            } else if (c < ' ' || c > '~') {
                json.append(String.format("\\u%04x", (int) c));
            } else {
                json.append(c);
            }
        }
        json.append('"');
    }
}
