/**
 * @fileoverview Convierte el GLB de la mascota en objetos three.js: mallas con esqueleto y formas
 * clave, materiales sin luces (la iluminación va horneada en los colores) y animaciones.
 */

import * as THREE from '/vendor/three/three-0.170.0.module.min.js';

const ATTRIBUTES = {
    POSITION: 'position',
    TEXCOORD_0: 'uv',
    COLOR_0: 'color',
    JOINTS_0: 'skinIndex',
    WEIGHTS_0: 'skinWeight'
};
const TRACKS = {
    rotation: ['quaternion', THREE.QuaternionKeyframeTrack],
    translation: ['position', THREE.VectorKeyframeTrack],
    scale: ['scale', THREE.VectorKeyframeTrack],
    weights: ['morphTargetInfluences', THREE.NumberKeyframeTrack]
};

function bufferAttribute(glb, index) {
    const { array, itemSize, normalized } = glb.accessor(index);
    return new THREE.BufferAttribute(array, itemSize, normalized);
}

async function loadTexture(glb, source) {
    const image = glb.json.images[source];
    const bitmap = await createImageBitmap(new Blob([glb.view(image.bufferView)], { type: image.mimeType }));
    const texture = new THREE.Texture(bitmap);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
}

function buildMaterial(source, textures) {
    const { baseColorTexture, baseColorFactor } = source.pbrMetallicRoughness || {};
    const material = new THREE.MeshBasicMaterial({
        map: baseColorTexture ? textures[baseColorTexture.index] : null,
        side: source.doubleSided ? THREE.DoubleSide : THREE.FrontSide
    });
    if (baseColorFactor) material.color.setRGB(...baseColorFactor.slice(0, 3));
    return material;
}

function buildNodes({ nodes, skins = [] }) {
    const joints = new Set(skins.flatMap(skin => skin.joints));
    const built = nodes.map((source, index) => {
        const node = joints.has(index) ? new THREE.Bone() : new THREE.Group();
        if (source.translation) node.position.fromArray(source.translation);
        if (source.rotation) node.quaternion.fromArray(source.rotation);
        if (source.scale) node.scale.fromArray(source.scale);
        return node;
    });
    nodes.forEach((source, index) => (source.children || []).forEach(child => built[index].add(built[child])));
    return built;
}

function buildSkeleton(glb, skin, nodes) {
    const { array } = glb.accessor(skin.inverseBindMatrices);
    const inverses = skin.joints.map((_, i) => new THREE.Matrix4().fromArray(array, i * 16));
    return new THREE.Skeleton(skin.joints.map(joint => nodes[joint]), inverses);
}

function buildGeometry(glb, { attributes, indices, targets }) {
    const geometry = new THREE.BufferGeometry();
    Object.entries(ATTRIBUTES).forEach(([from, to]) => {
        if (attributes[from] !== undefined) geometry.setAttribute(to, bufferAttribute(glb, attributes[from]));
    });
    geometry.setIndex(bufferAttribute(glb, indices));
    if (targets) {
        geometry.morphAttributes.position = targets.map(target => bufferAttribute(glb, target.POSITION));
        geometry.morphTargetsRelative = true;
    }
    return geometry;
}

function buildMesh(glb, primitive, material, skeleton) {
    if (primitive.attributes.COLOR_0 !== undefined) material.vertexColors = true;
    const geometry = buildGeometry(glb, primitive);
    if (!skeleton) return new THREE.Mesh(geometry, material);
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    return mesh;
}

function attachMeshes(glb, nodes, materials) {
    const { json } = glb;
    const skeletons = (json.skins || []).map(skin => buildSkeleton(glb, skin, nodes));
    return json.nodes.flatMap((source, index) => {
        if (source.mesh === undefined) return [];
        const parts = json.meshes[source.mesh].primitives.map(primitive =>
            buildMesh(glb, primitive, materials[primitive.material], skeletons[source.skin])
        );
        nodes[index].add(...parts);
        return parts;
    });
}

function buildClip(glb, { name, channels, samplers }, nodes) {
    const tracks = channels.flatMap(({ sampler, target }) => {
        const [property, Track] = TRACKS[target.path];
        const times = glb.accessor(samplers[sampler].input).array;
        const values = glb.accessor(samplers[sampler].output).array;
        // Las formas clave viven en las mallas del nodo; los huesos, en el propio nodo.
        const owners = target.path === 'weights' ? nodes[target.node].children : [nodes[target.node]];
        return owners.map(owner => new Track(`${owner.uuid}.${property}`, times, values));
    });
    return new THREE.AnimationClip(name, -1, tracks);
}

/**
 * Construye la escena de la mascota.
 * @param {object} glb resultado de `readGlb`
 * @returns {Promise<{root: THREE.Group, clips: THREE.AnimationClip[], dispose: function}>}
 */
export async function buildMascot(glb) {
    const { json } = glb;
    const textures = await Promise.all((json.textures || []).map(({ source }) => loadTexture(glb, source)));
    const materials = json.materials.map(source => buildMaterial(source, textures));
    const nodes = buildNodes(json);
    const meshes = attachMeshes(glb, nodes, materials);
    const root = new THREE.Group();
    root.add(...json.scenes[json.scene || 0].nodes.map(index => nodes[index]));
    const clips = (json.animations || []).map(animation => buildClip(glb, animation, nodes));
    const dispose = () => {
        meshes.forEach(mesh => {
            mesh.geometry.dispose();
            mesh.skeleton?.dispose();
        });
        [...materials, ...textures].forEach(resource => resource.dispose());
    };
    return { root, clips, dispose };
}
