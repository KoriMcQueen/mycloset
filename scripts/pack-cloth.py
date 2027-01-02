# Makes the clothes model fit for a phone: a quarter of the size, and open to any input size.
# Needs: pip install onnx onnxruntime
import sys
import onnx
from onnxruntime.quantization import QuantType, quantize_dynamic

source, out = sys.argv[1:3]
model = onnx.load(source)
graph = model.graph

# The first output is the answer. The others only helped in training.
while len(graph.output) > 1:
    graph.output.pop()
wanted = {o.name for o in graph.output}
kept = []
for node in reversed(graph.node):
    if any(o in wanted for o in node.output):
        kept.append(node)
        wanted.update(node.input)
del graph.node[:]
graph.node.extend(reversed(kept))
weights = [w for w in graph.initializer if w.name in wanted]
del graph.initializer[:]
graph.initializer.extend(weights)

def free(value):
    for n, dim in enumerate(value.type.tensor_type.shape.dim):
        if n == 0:
            dim.dim_value = 1
        elif n > 1:
            dim.dim_param = f'{value.name}_{n}'

model_input = [i for i in graph.input if i.name == 'input']
del graph.input[:]
graph.input.extend(model_input)
for value in [*graph.input, *graph.output]:
    free(value)
del graph.value_info[:]
onnx.save(model, out + '.part')
quantize_dynamic(out + '.part', out, weight_type=QuantType.QUInt8)
model = onnx.load(out)
del model.graph.value_info[:]
onnx.save(model, out)
